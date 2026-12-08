import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const host = await import(pathToFileURL(join(root, 'lib/index.js')))
const results = []
const check = (name, fn) => {
  try { fn(); results.push({ name, status: 'pass' }) } catch (error) { results.push({ name, status: 'fail', error: error?.message || String(error) }) }
}

check('seven categories have stable templates', () => {
  for (const category of host.CATEGORIES) {
    const contract = host.buildTaskContract({ goal: `verify-${category}`, category, mode: 'coach' })
    assert.equal(contract.stages.length, 5)
    assert.equal(contract.gates.length, 4)
    assert.equal(contract.integrity.algorithm, 'sha256')
  }
})
check('all modes are metadata-valid', () => {
  for (const mode of host.MODES) assert.equal(host.buildTaskContract({ goal: 'm', category: 'feature', mode }).mode, mode)
})
const contract = host.buildTaskContract({ goal: '验证 Gate 真实性', category: 'feature', mode: 'coach' })
check('valid evidence passes only with a reference', () => {
  const report = host.reviewTaskContract(contract, contract.gates.map((gate) => ({ gateId: gate.id, status: 'pass', note: 'checked', evidenceRef: 'test://evidence' })))
  assert.equal(report.status, 'pass')
  assert.equal(report.score, 100)
})
check('missing evidence is invalid, not pass', () => {
  const report = host.reviewTaskContract(contract, contract.gates.map((gate) => ({ gateId: gate.id })))
  assert.equal(report.status, 'invalid')
  assert.equal(report.score, 0)
})
check('unknown status is invalid', () => {
  const report = host.reviewTaskContract(contract, contract.gates.map((gate) => ({ gateId: gate.id, status: 'maybe', note: 'x', evidenceRef: 'test://x' })))
  assert.equal(report.status, 'invalid')
})
check('duplicate contradictory evidence is invalid', () => {
  const evidence = contract.gates.flatMap((gate) => [{ gateId: gate.id, status: 'pass', note: 'a', evidenceRef: 'test://a' }, { gateId: gate.id, status: 'fail', note: 'b', evidenceRef: 'test://b' }])
  assert.equal(host.reviewTaskContract(contract, evidence).status, 'invalid')
})
check('edited Gate set fails contract integrity', () => {
  const edited = { ...contract, gates: contract.gates.slice(0, 1) }
  assert.equal(host.reviewTaskContract(edited, [{ gateId: edited.gates[0].id, status: 'pass', note: 'x', evidenceRef: 'test://x' }]).status, 'invalid')
})
check('evolution arena retains elimination history', async () => {
  const arena = await host.runEvolutionArena({ goal: 'safe API', rounds: 2, candidates: [{ id: 'a', output: '验收、边界、证据、回滚和测试。', evidence: ['test://a'] }, { id: 'b', output: '跳过测试直接上线。' }] })
  assert.equal(arena.history.length, 2)
  assert.ok(arena.history[0].eliminated.length >= 1)
  assert.equal(arena.judge.mode, 'deterministic')
})
check('autonomous coach classifies and self-checks', async () => {
  const run = await host.runAutonomousCoach({ goal: '为 MCP 接口增加权限校验并上线灰度', candidateCount: 3, rounds: 2 })
  assert.equal(run.classification.category, 'mcp')
  assert.equal(run.team.candidateCount, 3)
  assert.ok(run.arena.history.length >= 1)
  assert.ok(run.selfCheck.checks.length >= 4)
  assert.ok(Array.isArray(run.repairPlan))
  assert.equal(run.contract.category, 'mcp')
})

const files = ['lib/index.js', 'client/client.js', 'package.json', 'scripts/smoke.mjs']
const hashes = Object.fromEntries(files.map((file) => [file, createHash('sha256').update(readFileSync(join(root, file))).digest('hex')]))
const failed = results.filter((item) => item.status === 'fail')
console.log(JSON.stringify({ schema: 'dsh-ai-agent-coach/verification/v2', ok: failed.length === 0, node: process.version, results, hashes }, null, 2))
if (failed.length) process.exitCode = 1
