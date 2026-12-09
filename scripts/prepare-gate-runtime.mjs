// Build the exact deterministic contract used by the live tool call.
// This is not acceptance evidence and does not call any model.
import { writeFileSync } from 'node:fs'
import { buildTaskContract } from '../lib/index.js'
const contract = buildTaskContract({
  category: 'feature', goal: 'Gate 验收链路运行时验收', mode: 'coach',
  acceptance: [
    'Gate 工具输出结构化报告并保留完整契约标识与逐项证据',
    '报告仅应用于相同契约 ID 和完整性哈希，旧报告不能套用',
    '报告页和大盘展示真实 Gate 状态及证据，空证据不能通过',
    '持久化、回放、契约错配和缺证据回归全部通过',
  ],
  allowedPaths: ['lib/index.js', 'client/client.js', 'scripts/', 'docs/', 'package.json'],
})
writeFileSync(new URL('../docs/gate-runtime-contract.json', import.meta.url), JSON.stringify(contract, null, 2) + '\n')
console.log(JSON.stringify({ id: contract.id, integrity: contract.integrity, artifact: 'docs/gate-runtime-contract.json' }, null, 2))
const mismatch = buildTaskContract({
  category: contract.category, goal: contract.goal, mode: contract.mode,
  acceptance: [...contract.acceptance, 'negative mismatch fixture only'], allowedPaths: contract.allowedPaths,
})
writeFileSync(new URL('../docs/gate-runtime-mismatch-contract.json', import.meta.url), JSON.stringify(mismatch, null, 2) + '\n')
console.log(JSON.stringify({ negativeFixtureOnly: true, id: mismatch.id, integrity: mismatch.integrity, addedAcceptance: 'negative mismatch fixture only' }, null, 2))
