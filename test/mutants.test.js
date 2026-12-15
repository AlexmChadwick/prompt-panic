import assert from 'node:assert/strict'
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'
import { variantCases } from '../fixtures/variants.js'
import * as original from '../public/game.js'

const mutations = [
  ['C0', 'parse', 'hasRole', "formats.has(noun.replace(/s$/, ''))", 'formats.has(noun)'],
  ['C1', 'difficulty', 'exactDelegation', "'tackle', ", '']
]

for (const [id, file, fn, target, replacement] of mutations) {
  test(id + ' kills the ' + fn + ' mutant', async t => {
    const dir = mkdtempSync(join(tmpdir(), 'prompt-mutant-'))
    t.after(() => rmSync(dir, { recursive: true, force: true }))
    writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
    for (const name of ['game', 'difficulty', 'parse', 'judge', 'weights', 'coding', 'rules', 'extra', 'extra-topics']) {
      copyFileSync(new URL('../public/' + name + '.js', import.meta.url), join(dir, name + '.js'))
    }
    const path = join(dir, file + '.js')
    const source = readFileSync(path, 'utf8')
    assert.ok(source.includes(target), 'Update mutation target for ' + fn + ' in public/' + file + '.js')
    writeFileSync(path, source.replace(target, replacement))
    await import(pathToFileURL(path))
    const mutant = await import(pathToFileURL(join(dir, 'game.js')))
    const row = [...variantCases()].find(v => v.name === id)
    const prompts = original.rounds.map(round => row.build(round.title, round))
    const [pass, fail] = id === 'C0' ? [mutant, original] : [original, mutant]
    assert.equal(pass.scoreGame(prompts, 'classic', row.difficulty).score, 100)
    for (const [i, prompt] of prompts.entries()) {
      assert.throws(() => fail.scoreRound(i, prompt, 'classic', row.difficulty), /Incomplete round/)
    }
  })
}
