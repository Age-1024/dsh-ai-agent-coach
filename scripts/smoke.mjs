import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
assert.equal(pkg.name, 'dsh-ai-agent-coach')
assert.equal(pkg.version, '0.1.0')
assert.equal(pkg.main, 'lib/index.js')
assert.equal(pkg.dsh.client.platform, 'web')
assert.deepEqual(pkg.dsh.client.inject, ['slots'])
assert.equal(pkg.dsh.compatibility.dshReleases['0.2.2-rc.1'], 'compatible')

const host = await import(pathToFileURL(join(root, 'lib/index.js')))
assert.equal(host.name, 'dsh-ai-agent-coach')
assert.deepEqual(host.inject, ['tools', 'commands'])
const contract = host.buildTaskContract({ goal: '增加健康检查接口', category: 'feature', mode: 'coach' })
assert.equal(contract.category, 'feature')
assert.equal(contract.gates.length, 4)
const report = host.reviewTaskContract(contract, contract.gates.map((gate) => ({ gateId: gate.id, status: 'pass', note: 'smoke evidence' })))
assert.equal(report.status, 'pass')
assert.equal(report.score, 100)

for (const file of ['lib/index.js', 'client/client.js', 'cordis.patch.yml', 'assets/logo.svg', 'README.md', 'README.zh.md', 'LICENSE', 'skills/ai-engineering-coach/SKILL.md']) {
  assert.ok(existsSync(join(root, file)), `missing ${file}`)
}

console.log(JSON.stringify({ ok: true, package: pkg.name, version: pkg.version, contractId: contract.id, gateScore: report.score }, null, 2))
