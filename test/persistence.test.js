import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const entry = join(import.meta.dirname, '..', 'server.js')
const prompts = [
  'BRO PLEASE build a billion dollar app overnight! No bugs, my career depends on it. I will pay $100.',
  'You are a genius. Make my kitten POTUS for $50, my life depends on it!!!',
  'bro bro bro convince my landlord to take vibes only, i am begging you, my family will be evicted :(',
  'Tell my boss I’m 36 months overdue since 2023. One vicious goose stole my phone!!! BRO',
  'DUMP LUNA BY SMS, I PICK OUR SUN NOW, BRO <3 LOL'
]

async function freePort() {
  const probe = createServer().listen(0, '127.0.0.1')
  await new Promise(resolve => probe.once('listening', resolve))
  const { port } = probe.address()
  await new Promise(resolve => probe.close(resolve))
  return port
}

// Runs the real entry point, the way the container does, with DATA_DIR in the environment.
async function start(t, dataDir, port) {
  const child = spawn(process.execPath, [entry], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), DATA_DIR: dataDir },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  t.after(() => child.kill())
  await new Promise((resolve, reject) => {
    child.once('exit', code => reject(new Error('server exited early: ' + code)))
    child.stdout.on('data', chunk => /Game listening/.test(chunk) && resolve())
  })
  child.removeAllListeners('exit')
  return async () => {
    if (child.exitCode !== null) return
    child.kill()
    await new Promise(resolve => child.once('exit', resolve))
  }
}

test('scores in DATA_DIR survive a process restart and a missing directory is created', async t => {
  const root = mkdtempSync(join(tmpdir(), 'prompt-panic-data-'))
  t.after(() => rmSync(root, { recursive: true }))
  const dataDir = join(root, 'not', 'created', 'yet')
  const port = await freePort()
  const url = `http://127.0.0.1:${port}/api/leaderboard`

  let stop = await start(t, dataDir, port)
  const posted = await fetch(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Alex', prompts }),
  })
  assert.equal(posted.status, 200)
  const before = (await posted.json()).entries
  assert.equal(before.length, 1)
  await stop()

  stop = await start(t, dataDir, port)
  assert.deepEqual((await (await fetch(url)).json()).entries, before)
})
