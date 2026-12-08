import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
assert.equal(pkg.name, 'dsh-ai-agent-coach')
assert.match(pkg.version, /^\d+\.\d+\.\d+$/, 'version must be a plain semver')
assert.equal(pkg.main, 'lib/index.js')
assert.equal(pkg.dsh.client.platform, 'web')
assert.deepEqual(pkg.dsh.client.inject, ['@deepseek-ai/dsh-client-ui-slots', '@deepseek-ai/dsh-client-ui-sidebar-right'])
assert.equal(pkg.dsh.compatibility.dshReleases['0.2.2-rc.1'], 'compatible')

const host = await import(pathToFileURL(join(root, 'lib/index.js')))
assert.equal(host.name, 'dsh-ai-agent-coach')
assert.deepEqual(host.inject, ['tools', 'commands'])
const contract = host.buildTaskContract({ goal: '增加健康检查接口', category: 'feature', mode: 'coach' })
assert.equal(contract.category, 'feature')
assert.equal(contract.gates.length, 4)
const promptPack = host.buildPromptPack({ contract })
assert.equal(promptPack.schema, 'dsh-ai-agent-coach/prompt-pack/v1')
assert.ok(promptPack.prompts.coach.includes('教练'))
assert.ok(promptPack.prompts.learner.includes('学员'))
assert.ok(promptPack.prompts.reviewer.includes('独立评审'))
assert.ok(promptPack.prompts.arena.includes('竞技场'))
const report = host.reviewTaskContract(contract, contract.gates.map((gate) => ({ gateId: gate.id, status: 'pass', note: 'smoke evidence', evidenceRef: 'smoke://gate-evidence' })))
assert.equal(report.status, 'pass')
assert.equal(report.score, 100)
const forged = host.reviewTaskContract(contract, contract.gates.map((gate) => ({ gateId: gate.id })))
assert.equal(forged.status, 'invalid')
assert.equal(forged.score, 0)
const invalidStatus = host.reviewTaskContract(contract, contract.gates.map((gate) => ({ gateId: gate.id, status: 'unknown', note: 'fake', evidenceRef: 'smoke://invalid' })))
assert.equal(invalidStatus.status, 'invalid')
const modified = { ...contract, gates: contract.gates.slice(0, 1) }
const modifiedReport = host.reviewTaskContract(modified, [{ gateId: modified.gates[0].id, status: 'pass', note: 'fake', evidenceRef: 'smoke://modified' }])
assert.equal(modifiedReport.status, 'invalid')
const duplicate = host.reviewTaskContract(contract, contract.gates.flatMap((gate) => [{ gateId: gate.id, status: 'pass', note: 'a', evidenceRef: 'smoke://a' }, { gateId: gate.id, status: 'fail', note: 'b', evidenceRef: 'smoke://b' }]))
assert.equal(duplicate.status, 'invalid')
const arena = await host.runEvolutionArena({
  goal: '设计一个安全的登录 API',
  rounds: 2,
  survivorCount: 1,
  mutationCount: 2,
  candidates: [
    { id: 'alpha', agent: '需求 Agent', output: '先澄清目标，定义登录成功、失败、权限和验收测试，并保留证据。', evidence: ['acceptance-tests.md'] },
    { id: 'beta', agent: '实现 Agent', output: '直接改生产接口并跳过测试即可快速上线。', evidence: [] },
  ],
})
assert.equal(arena.schema, 'dsh-ai-agent-coach/evolution-arena/v2')
assert.equal(arena.judge.mode, 'deterministic')
// Without a model judge there is no basis for a winner or for elimination.
assert.equal(arena.status, 'degraded')
assert.equal(arena.best, null)
assert.equal(arena.history.length, 1)
assert.equal(arena.history[0].judge, 'degraded-reference')
assert.equal(arena.history[0].eliminated.length, 0)
assert.equal(arena.history[0].rankings.length, 2, 'every candidate still gets a reference score')
// With too few real candidates there is no contest at all.
const blocked = await host.runEvolutionArena({ goal: '设计一个安全的登录 API', candidates: [{ id: 'only', output: '只有一个候选' }] })
assert.equal(blocked.status, 'blocked')
assert.equal(blocked.best, null)

for (const file of ['lib/index.js', 'client/client.js', 'cordis.patch.yml', 'assets/logo.svg', 'README.md', 'README.zh.md', 'LICENSE', 'skills/ai-engineering-coach/SKILL.md']) {
  assert.ok(existsSync(join(root, file)), `missing ${file}`)
}

console.log(JSON.stringify({ ok: true, package: pkg.name, version: pkg.version, contractId: contract.id, gateScore: report.score }, null, 2))
