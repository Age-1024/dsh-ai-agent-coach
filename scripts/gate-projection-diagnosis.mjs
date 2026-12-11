// Diagnostic only: synthetic evidence below is NOT product acceptance.
import assert from 'node:assert/strict'
import { buildTaskContract, reviewTaskContract, coachRecordOf, applyCoachSessionEvent as rawApplyCoachSessionEvent } from '../lib/index.js'
import { applyFixtureCoachSessionEvent } from './coach-source-fixture.mjs'
const applyCoachSessionEvent = applyFixtureCoachSessionEvent(rawApplyCoachSessionEvent)

const contract = buildTaskContract({ goal: 'Gate projection diagnosis', category: 'feature' })
const evidence = contract.gates.map(gate => ({
  gateId: gate.id, status: 'pass', note: 'Synthetic diagnostic fixture; not product acceptance', command: 'fixture',
}))
const report = reviewTaskContract(contract, evidence)
const before = applyCoachSessionEvent(null, {
  type: 'tool/result', seq: 1, data: { meta: { coachRecord: coachRecordOf(contract) } },
})
const oldPath = applyCoachSessionEvent(before, {
  type: 'tool/result', seq: 2, data: { message: { content: [{ type: 'text', text: report.summary }] } },
})
const structured = applyCoachSessionEvent(before, {
  type: 'tool/result', seq: 2, data: { meta: { coachRecord: { kind: 'gate-review', report } } },
})
assert.equal(report.status, 'pass')
assert.equal(oldPath.review, null)
assert.equal(oldPath.updatedSeq, before.updatedSeq)
assert.equal(structured.review.status, 'pass')
assert.equal(structured.review.contractHash, contract.integrity.hash)
assert.equal(structured.review.results.length, contract.gates.length)
console.log(JSON.stringify({
  diagnosticOnly: true,
  reviewStatus: report.status,
  gateResults: report.results.length,
  oldSummaryPathStoresReview: Boolean(oldPath.review),
  structuredPathStoresReview: Boolean(structured.review),
  storedContractHash: structured.review.contractHash,
  lastRecord: structured.diagnostics.lastKind,
  contentSeqBefore: before.updatedSeq,
  contentSeqAfter: structured.updatedSeq,
}, null, 2))
