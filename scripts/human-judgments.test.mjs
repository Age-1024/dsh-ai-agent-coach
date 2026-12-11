// Offline end-to-end tests of actual native handler + committed projection fold.
import test from 'node:test'
import assert from 'node:assert/strict'
import { humanCommandFixture } from './human-command-fixtures.mjs'
import { parseHumanRequest, foldHumanCommand } from '../lib/human-judgments.js'
import { stableDigest } from '../lib/arena-policy.js'

 test('registered native command persists a version-bound human reference without executing a candidate', async () => {
  const fixture = await humanCommandFixture()
  const request = fixture.request()
  const result = fixture.execute(request)
  assert.equal(result.receipt.status, 'saved')
  assert.equal(fixture.state.humanJudgments.length, 1)
  assert.equal(fixture.state.humanJudgments[0].inputHash, stableDigest(request))
  assert.equal(fixture.state.humanJudgments[0].actor, 'human-command')
  assert.equal(fixture.state.humanJudgments[0].executionAuthorized, false)
  assert.equal(fixture.state.humanJudgments[0].eligibility.open, false, 'the fixture has no strong judge')
  assert.equal(fixture.state.judgmentReceipts[0].commandId, fixture.state.humanJudgments[0].sourceCommandId)
  fixture.dispose()
})
 test('equivalent concurrent commands produce exactly one authoritative human record', async () => {
  const fixture = await humanCommandFixture()
  const request = fixture.request()
  const a = fixture.prepare(request), b = fixture.prepare(request)
  assert.equal(JSON.parse(a.result.text).status, 'saved')
  assert.equal(JSON.parse(b.result.text).status, 'saved')
  fixture.settle(b); fixture.settle(a)
  const receipts = fixture.state.judgmentReceipts
  assert.equal(fixture.state.humanJudgments.length, 1)
  assert.equal(receipts.length, 2)
  assert.equal(receipts.filter(receipt => receipt.duplicate === false).length, 1)
  assert.equal(receipts.filter(receipt => receipt.duplicate === true).length, 1)
  assert.deepEqual(receipts[0].record, receipts[1].record)
  assert.equal(receipts[0].record.sourceCommandId, b.commandId)
  fixture.dispose()
})
 test('conflicting concurrent payloads cannot overwrite the committed choice', async () => {
  const fixture = await humanCommandFixture()
  const request = fixture.request()
  const a = fixture.prepare(request), b = fixture.prepare({ ...request, score: 91 })
  fixture.settle(a); fixture.settle(b)
  assert.equal(fixture.state.humanJudgments.length, 1)
  assert.equal(fixture.state.humanJudgments[0].score, 82)
  assert.equal(fixture.state.judgmentReceipts.at(-1).status, 'rejected')
  assert.equal(fixture.state.judgmentReceipts.at(-1).code, 'REQUEST_CONFLICT')
  fixture.dispose()
})
 test('sequential same-request retry is idempotent and different payload is rejected', async () => {
  const fixture = await humanCommandFixture()
  const request = fixture.request()
  fixture.execute(request)
  const again = fixture.execute(request)
  assert.equal(again.receipt.duplicate, true)
  assert.equal(fixture.state.humanJudgments.length, 1)
  assert.equal(fixture.execute({ ...request, action: 'retire' }).receipt.code, 'REQUEST_CONFLICT')
  assert.equal(fixture.state.humanJudgments.length, 1)
  fixture.dispose()
})
 test('retire and restore are real native records and cannot bypass retirement', async () => {
  const fixture = await humanCommandFixture()
  assert.equal(fixture.execute(fixture.request({ action: 'restore' })).receipt.code, 'NOT_RETIRED')
  assert.equal(fixture.execute(fixture.request({ action: 'retire' })).receipt.status, 'saved')
  assert.equal(fixture.execute(fixture.request()).receipt.code, 'RETIRED_CANDIDATE')
  assert.equal(fixture.execute(fixture.request({ action: 'restore' })).receipt.status, 'saved')
  assert.equal(fixture.execute(fixture.request()).receipt.status, 'saved')
  assert.equal(fixture.state.humanJudgments.length, 3)
  assert.ok(fixture.state.humanJudgments.every(record => record.executionAuthorized === false))
  fixture.dispose()
})
 test('stale run/candidate versions fail closed with structured native rejection', async () => {
  const fixture = await humanCommandFixture()
  for (const changes of [{ runHash: '0'.repeat(64) }, { candidateHash: '0'.repeat(64) }, { contractHash: '0'.repeat(64) }, { candidateId: 'missing' }]) {
    assert.equal(fixture.execute(fixture.request(changes)).receipt.status, 'rejected')
  }
  assert.equal(fixture.state.humanJudgments.length, 0)
  fixture.dispose()
})
 test('native command rejects subagents and mismatched Session identities', async () => {
  const fixture = await humanCommandFixture()
  for (const agent of [
    { ...fixture.actor, session: { ...fixture.actor.session, header: { origin: 'subagent' } } },
    { ...fixture.actor, session: { ...fixture.actor.session, id: 'other-session' } },
  ]) {
    assert.equal(fixture.execute(fixture.request(), { agent }).receipt.code, 'NO_USER_SESSION')
  }
  assert.equal(fixture.state.humanJudgments.length, 0)
  fixture.dispose()
})
 test('aborted native command records rejection and never records human selection', async () => {
  const fixture = await humanCommandFixture()
  const controller = new AbortController(); controller.abort()
  assert.equal(fixture.execute(fixture.request(), { signal: controller.signal }).receipt.code, 'ABORTED')
  assert.equal(fixture.state.humanJudgments.length, 0)
  fixture.dispose()
})
 test('tool text and unmatched or repeated done events cannot fabricate an additional human record', async () => {
  const fixture = await humanCommandFixture()
  const pending = fixture.prepare(fixture.request())
  const first = fixture.settle(pending)
  assert.equal(foldHumanCommand(first.state, first.event), first.state)
  const unmatched = { type: 'command/done', seq: 100, data: { commandId: 'unknown', kind: 'success', text: pending.result.text } }
  assert.equal(foldHumanCommand(first.state, unmatched), first.state)
  assert.equal(foldHumanCommand(first.state, { type: 'tool/result', seq: 101, data: { text: pending.result.text } }), first.state)
  assert.equal(fixture.state.humanJudgments.length, 1)
  fixture.dispose()
})
 test('strict native parser rejects user-supplied actor and invalid scoring', () => {
  for (const request of [{ actor: 'human-command' }, { score: 1.5 }, { score: 101 }, { reason: '' }]) {
    assert.equal(parseHumanRequest(JSON.stringify(request)).ok, false)
  }
  assert.equal(parseHumanRequest('not JSON').ok, false)
})
