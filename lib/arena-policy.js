import { createHash } from 'node:crypto'

// Same canonical ordering as the task-contract integrity calculation.
function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${stableJson(value[key])}`).join(',')}}`
  return JSON.stringify(value)
}
export const stableDigest = value => createHash('sha256').update(stableJson(value)).digest('hex')
const clean = value => typeof value === 'string' ? value.trim() : ''
const clone = value => JSON.parse(JSON.stringify(value))
function candidateSnapshot(candidate) {
  return { id: clean(candidate?.id), output: clean(candidate?.output), evidence: Array.isArray(candidate?.evidence) ? candidate.evidence.map(clean).filter(Boolean) : [] }
}
export const candidateVersionHash = candidate => stableDigest(candidateSnapshot(candidate))
const hasProof = item => Boolean(clean(item?.note || item?.evidence) && (clean(item?.evidenceRef) || clean(item?.source) || clean(item?.command)))

// Seal an immutable declaration; the seal detects stale/tampered data, not whether
// a command was actually executed. Actual execution receipts are a separate gate.
export function createBoundGateReport({ contract, candidate, runId, gateReport, acceptanceEvidence = [] }) {
  const payload = clone({
    schema: 'dsh-ai-agent-coach/arena-gate-binding/v1',
    runId: clean(runId), contractId: clean(contract?.id), contractHash: contract?.integrity?.hash || null,
    candidateId: clean(candidate?.id), candidateHash: candidateVersionHash(candidate),
    gateReport: gateReport || null,
    acceptanceEvidence: Array.isArray(acceptanceEvidence) ? acceptanceEvidence : [],
  })
  return { ...payload, integrity: { algorithm: 'sha256', hash: stableDigest(payload) } }
}

export function assessBoundGateReport({ contract, candidate, runId, report }) {
  const closed = (status, reason, gate = null) => ({ status, reason, passed: Number(gate?.passed) || 0, total: Number(gate?.total) || 0, open: false })
  try {
    if (!report) return closed('missing', '未提交绑定当前候选的 Gate 报告')
    if (!contract?.integrity?.hash || contract.integrity.algorithm !== 'sha256') return closed('invalid', '缺少当前完整契约及完整性哈希')
    const plainContract = { ...contract }; delete plainContract.integrity
    if (stableDigest(plainContract) !== contract.integrity.hash) return closed('invalid', '当前契约完整性哈希无效')
    if (!clean(runId) || !candidate?.id || !clean(candidate.output)) return closed('invalid', '缺少明确场次或候选内容')
    if (report.schema !== 'dsh-ai-agent-coach/arena-gate-binding/v1') return closed('invalid', '不是候选绑定报告，不能仅凭 status:pass 开门')
    const payload = { ...report }; delete payload.integrity
    if (report.integrity?.algorithm !== 'sha256' || stableDigest(payload) !== report.integrity.hash) return closed('invalid', '候选绑定报告完整性校验失败')
    if (report.contractId !== contract.id || report.contractHash !== contract.integrity.hash) return closed('invalid', '报告契约 ID 或完整哈希不匹配')
    if (report.runId !== runId) return closed('invalid', '报告不属于当前场次')
    if (report.candidateId !== candidate.id || report.candidateHash !== candidateVersionHash(candidate)) return closed('invalid', '报告不属于当前候选内容和证据版本')
    const gate = report.gateReport
    if (!gate || gate.schema !== 'dsh-ai-agent-coach/gate-review/v1' || gate.contractId !== contract.id || gate.contractHash !== contract.integrity.hash) return closed('invalid', '绑定报告中的 Gate 契约不匹配')
    if (!Array.isArray(contract.gates) || !Array.isArray(gate.results)) return closed('invalid', '缺少逐项 Gate 结果', gate)
    const expected = contract.gates.map(item => item.id)
    const ids = gate.results.map(item => item.gateId)
    if (!expected.length || new Set(expected).size !== expected.length || new Set(ids).size !== ids.length || ids.length !== expected.length || expected.some(id => !ids.includes(id))) return closed('invalid', '逐项 Gate 与完整契约不一致', gate)
    if (gate.status !== 'pass' || gate.passed !== expected.length || gate.total !== expected.length || gate.failed !== 0 || gate.blocked !== 0 || (gate.invalid || 0) !== 0 || gate.results.some(item => item.status !== 'pass' || !hasProof(item))) return closed('blocked', 'Gate 未全部通过或通过项缺证据', gate)
    const criteria = contract.acceptance
    const acceptance = report.acceptanceEvidence
    if (!Array.isArray(criteria) || !criteria.length || new Set(criteria).size !== criteria.length || !Array.isArray(acceptance)) return closed('invalid', '缺少明确且唯一的验收标准', gate)
    const actual = acceptance.map(item => item.criterion)
    if (actual.length !== criteria.length || new Set(actual).size !== actual.length || criteria.some(criterion => !actual.includes(criterion))) return closed('blocked', '未逐项提交全部验收标准的证据', gate)
    if (acceptance.some(item => item.status !== 'pass' || !hasProof(item))) return closed('blocked', '验收标准未全部通过或缺证据', gate)
    return { status: 'pass', passed: gate.passed, total: gate.total, open: true, reason: null,
      runId, candidateId: candidate.id, candidateHash: report.candidateHash, contractId: contract.id, contractHash: contract.integrity.hash }
  } catch { return closed('invalid', '候选绑定报告结构无法验证') }
}
