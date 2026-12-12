import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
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

// Runs the real entry point, the way the container does, with DATA_DIR in the environment.
// Port 0 lets the OS assign a free port, which the startup line reports back.
async function start(t, dataDir, port = 0) {
  const child = spawn(process.execPath, [entry], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), DATA_DIR: dataDir },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  t.after(() => child.kill())
  let output = ''
  const assigned = await new Promise((resolve, reject) => {
    child.once('exit', code => reject(new Error('server exited early: ' + code)))
    child.stdout.on('data', chunk => {
      output += chunk
      const match = output.match(/Game listening on http:\/\/[^/:\s]+:(\d+)\//)
      if (match) resolve(Number(match[1]))
    })
  })
  child.removeAllListeners('exit')
  const stop = async () => {
    if (child.exitCode !== null) return
    child.kill()
    await new Promise(resolve => child.once('exit', resolve))
  }
  return { port: assigned, stop }
}

const leaderboard = port => `http://127.0.0.1:${port}/api/leaderboard`

test('scores in DATA_DIR survive a process restart and a missing directory is created', { timeout: 15000 }, async t => {
  const root = mkdtempSync(join(tmpdir(), 'prompt-panic-data-'))
  t.after(() => rmSync(root, { recursive: true }))
  const dataDir = join(root, 'not', 'created', 'yet')

  let server = await start(t, dataDir)
  const posted = await fetch(leaderboard(server.port), {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Alex', prompts }),
  })
  assert.equal(posted.status, 200)
  const before = (await posted.json()).entries
  assert.equal(before.length, 1)
  await server.stop()

  // Reuse the same port so a second start cannot land on a different address.
  server = await start(t, dataDir, server.port)
  assert.deepEqual((await (await fetch(leaderboard(server.port))).json()).entries, before)
})
