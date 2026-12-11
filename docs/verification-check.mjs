import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const clientSource = readFileSync(join(root, 'client/client.js'), 'utf8')
const host = await import(pathToFileURL(join(root, 'lib/index.js')))
const results = []
const checks = []
const check = (name, fn) => { checks.push({ name, fn }) }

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
check('evolution arena without a judge reports a reference only', async () => {
  const arena = await host.runEvolutionArena({ goal: 'safe API', rounds: 2, candidates: [{ id: 'a', output: '验收、边界、证据、回滚和测试。', evidence: ['test://a'] }, { id: 'b', output: '跳过测试直接上线。' }] })
  assert.equal(arena.judge.mode, 'deterministic')
  assert.equal(arena.status, 'degraded')
  assert.equal(arena.best, null, 'no winner may be named without a judge')
  assert.equal(arena.history.length, 1, 'no offspring means no second generation')
  assert.equal(arena.history[0].eliminated.length, 0, 'nothing may be eliminated without a judge')
  assert.equal(arena.history[0].rankings.length, 2)
})
check('nothing sends or overwrites input automatically', () => {
  assert.doesNotMatch(clientSource, /markSessionBootstrapped\(/)
  assert.doesNotMatch(clientSource, /\.submit\(/)
  assert.doesNotMatch(clientSource, /setDraft\(/)
  assert.doesNotMatch(clientSource, /insertText\(/, 'the panel no longer writes into the composer at all')
  assert.doesNotMatch(clientSource, /AI 教练已自动绑定当前会话/)
  // Services the client catalog does not expose must not be assumed to exist.
  assert.doesNotMatch(clientSource, /sidebarRightTabs/)
  assert.doesNotMatch(clientSource, /openTab\(/)
  // Progress may only be read from Host-owned projections, never self-computed.
  assert.match(clientSource, /projectionValues/)
  assert.match(clientSource, /values\?\.todos/)
  assert.doesNotMatch(clientSource, /[^a-zA-Z]runAutonomyLocal\(/)
})
check('coaching advice is derived from the session record', () => {
  assert.match(clientSource, /function nextStepOf\(todos, goal\)/)
  assert.match(clientSource, /kind: 'continue'/)
  assert.match(clientSource, /kind: 'review'/)
  // An unreported projection must not be treated as "no steps".
  assert.match(clientSource, /todos === undefined/)
})
check('one session one task is readable from the Host side too', async () => {
  const session = { id: 'session-check' }
  const projections = { stateOf: (_session, key) => key === 'goal' ? { objective: '增加健康检查接口' } : (key === 'todos' ? [{ content: '写实现', status: 'in_progress' }] : undefined) }
  const task = host.readSessionTask({ session, projections })
  assert.equal(task.status, 'ready')
  assert.equal(task.sessionId, 'session-check')
  assert.equal(task.contract.category, 'feature')
  assert.equal(task.nextStep.kind, 'continue')
  // The same rule must answer identically on both sides.
  assert.deepEqual(host.nextStepFrom([{ content: '写实现', status: 'in_progress' }], '增加健康检查接口'), task.nextStep)
  // A session without a goal never receives an invented objective.
  const bare = host.readSessionTask({ session, projections: { stateOf: () => undefined } })
  assert.equal(bare.status, 'no-goal')
  assert.equal(bare.goal, '')
})
check('autonomous coach classifies, and reports a shortage instead of inventing candidates', async () => {
  const run = await host.runAutonomousCoach({ goal: '为 MCP 接口增加权限校验并上线灰度', candidateCount: 3, rounds: 2 })
  assert.equal(run.classification.category, 'mcp')
  assert.equal(run.contract.category, 'mcp')
  assert.equal(run.team.candidateCount, 0, 'placeholder text is not a candidate')
  assert.equal(run.status, 'blocked')
  assert.equal(run.selfCheck, null)
  assert.ok(run.repairPlan.some((item) => item.checkId === 'candidates'))
  assert.equal(run.dialogueBinding.status, 'blocked')
})

for (const { name, fn } of checks) {
  try { await fn(); results.push({ name, status: 'pass' }) }
  catch (error) { results.push({ name, status: 'fail', error: error?.message || String(error) }) }
}

const files = ['lib/record-source.js', 'lib/stage-records.js', 'lib/stage-tool.js', 'scripts/record-source.test.mjs', 'scripts/stage-records.test.mjs', 'scripts/coach-source-fixture.mjs', 'lib/automatic-coach.js', 'scripts/automatic-coach.test.mjs', 'lib/arena-records.js', 'scripts/arena-records.test.mjs', 'lib/arena-policy.js', 'scripts/arena-policy.test.mjs', 'lib/index.js', 'lib/session-projection.js', 'client/client.js', 'package.json', 'scripts/smoke.mjs', 'scripts/session-projection.test.mjs', 'scripts/client-render.test.mjs', 'scripts/arena.test.mjs', 'scripts/session-task.test.mjs', 'scripts/guidance-parity.test.mjs', 'scripts/coach-projection.test.mjs', 'scripts/json-extract.test.mjs', 'scripts/gate-review.test.mjs', 'docs/verification-check.mjs']
const hashes = Object.fromEntries(files.map((file) => [file, createHash('sha256').update(readFileSync(join(root, file))).digest('hex')]))
const failed = results.filter((item) => item.status === 'fail')
console.log(JSON.stringify({ schema: 'dsh-ai-agent-coach/verification/v2', ok: failed.length === 0, node: process.version, results, hashes }, null, 2))
if (failed.length) process.exitCode = 1
