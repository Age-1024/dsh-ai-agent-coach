// Native selection feedback is a reference, never execution authorization.
import test from 'node:test'
import assert from 'node:assert/strict'
import { humanCandidateReference, automaticCoachText } from '../lib/automatic-coach.js'
import { humanCommandFixture } from './human-command-fixtures.mjs'
import { buildTaskContract, coachRecordOf } from '../lib/index.js'

 test('a real native selection feeds exact run/candidate version into the coach', async () => {
  const fixture = await humanCommandFixture()
  fixture.execute(fixture.request())
  const record = fixture.state.humanJudgments[0]
  const reference = humanCandidateReference(fixture.state, fixture.id)
  assert.equal(reference.handled, true)
  assert.equal(reference.reference.runId, fixture.run.runId)
  assert.equal(reference.reference.runHash, fixture.run.integrity.hash)
  assert.equal(reference.reference.candidateId, record.candidateId)
  assert.equal(reference.reference.candidateHash, record.candidateHash)
  assert.equal(reference.reference.humanJudgmentId, record.id)
  assert.equal(reference.reference.kind, 'human-direction-reference')
  assert.equal(reference.reference.executionAuthorized, false)
  const text = automaticCoachText(fixture.actor, { stateOf: () => fixture.state }, () => ({ status: 'ready', goal: fixture.contract.goal }))
  const data = JSON.parse(text.split('<coach-session-data>\n')[1].split('\n</coach-session-data>')[0])
  assert.deepEqual(data.candidateReference, reference.reference)
  assert.match(text, /coach_arena_report/)
  fixture.dispose()
})
 test('retirement suppresses prior model winner instead of automatically falling back', async () => {
  const fixture = await humanCommandFixture()
  fixture.execute(fixture.request())
  fixture.execute(fixture.request({ action: 'retire' }))
  // Pure read fixture: optional model winner must never overrule native retirement.
  const state = { ...fixture.state, runs: [{ ...fixture.run, adoptedWinner: fixture.run.initialCandidates[0] }] }
  assert.deepEqual(humanCandidateReference(state, fixture.id), { handled: true, reference: null })
  const text = automaticCoachText(fixture.actor, { stateOf: () => state }, () => ({ status: 'ready', goal: fixture.contract.goal }))
  assert.equal(JSON.parse(text.split('<coach-session-data>\n')[1].split('\n</coach-session-data>')[0]).candidateReference, null)
  fixture.dispose()
})
 test('cross-session and old-contract human records cannot guide the current task', async () => {
  const fixture = await humanCommandFixture()
  fixture.execute(fixture.request())
  assert.equal(humanCandidateReference({ ...fixture.state, ownerSessionId: 'other' }, fixture.id).reference, null)
  const next = buildTaskContract({ goal: 'Different task', category: 'feature' })
  assert.equal(humanCandidateReference({ ...fixture.state, contract: coachRecordOf(next).contract }, fixture.id).reference, null)
  fixture.dispose()
})
 test('stale versions or missing/corrupt primary receipt do not create references', async () => {
  const fixture = await humanCommandFixture()
  fixture.execute(fixture.request())
  assert.deepEqual(humanCandidateReference({ ...fixture.state, judgmentReceipts: [] }, fixture.id), { handled: true, reference: null })
  const receipt = structuredClone(fixture.state.judgmentReceipts[0]); receipt.record.reason = 'corrupt'
  assert.equal(humanCandidateReference({ ...fixture.state, judgmentReceipts: [receipt] }, fixture.id).reference, null)
  const run = { ...fixture.run, integrity: { hash: '0'.repeat(64) } }
  assert.equal(humanCandidateReference({ ...fixture.state, runs: [run] }, fixture.id).reference, null)
  fixture.dispose()
})
 test('model human declarations are not native user selections', async () => {
  const fixture = await humanCommandFixture()
  const state = { ...fixture.state, decisions: [{ kind: 'human', agent: 'A', reason: 'model declaration', run: fixture.run.runId }] }
  assert.deepEqual(humanCandidateReference(state, fixture.id), { handled: false, reference: null })
  fixture.dispose()
})
