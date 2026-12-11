// Offline harness for the actual browser bundle; no real Session commands run.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { webcrypto } from 'node:crypto'
import { stableDigest } from '../lib/arena-policy.js'
const originalCrypto = globalThis.crypto
if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true })
const source = readFileSync(new URL('../client/client.js', import.meta.url), 'utf8')
let plugin
new Function('window', 'require', source)({ __ModuleLoader__: { load(mod) { plugin = mod.factory(() => ({ createElement: () => null, useState: value => [value, () => {}] })) } } }, () => {})
assert.equal(plugin.name, 'dsh-ai-agent-coach')
const { digestRequest, verifyJudgmentReceipt, reconcileExpiredJudgment, pendingMarker, sendHumanCommand, readJudgmentJournal, writeJudgmentJournal, clearJudgmentJournal } = globalThis.__DSH_COACH_TEST_HOOKS__
const sessionId = 'session-judging-fixture'
const request = { requestId: 'req-fixture-1234', runId: 'run-1', runHash: 'a'.repeat(64), contractHash: 'b'.repeat(64), candidateId: 'candidate-a', candidateHash: 'c'.repeat(64), action: 'pick', score: 82, reason: '证据、排序和回滚' }
function fixture(hash = stableDigest(request)) {
  const record = { id: 'human-fixture', requestId: request.requestId, inputHash: hash, parentSessionId: sessionId, sourceCommandId: 'command-1', actor: 'human-command', runId: request.runId, runHash: request.runHash, contractHash: request.contractHash, candidateId: request.candidateId, candidateHash: request.candidateHash, action: request.action, score: request.score, reason: request.reason, createdAt: 12, eligibility: { open: false, reason: 'fixture only' }, executionAuthorized: false }
  const receipt = { schema: 'dsh-ai-agent-coach/human-receipt/v1', commandId: 'command-1', requestId: request.requestId, parentSessionId: sessionId, inputHash: hash, status: 'saved', code: null, message: 'fixture', duplicate: false, record }
  return { ownerSessionId: sessionId, runs: [{ runId: request.runId, integrity: { hash: request.runHash }, contractHash: request.contractHash }], judgmentReceipts: [receipt], humanJudgments: [structuredClone(record)] }
}
function fakeSession({ refId = sessionId, bindingId = sessionId, faceId = sessionId, response = { ok: true, value: { matched: true } }, ready, command } = {}) {
  let released = 0, called = 0, line
  const binding = { sessionId: bindingId, session: { sessionId: faceId, command: command || (async value => { called++; line = value; return response }) } }
  const sessions = { retain(id, options) { assert.equal(id, sessionId); assert.equal(options.source, 'controllerOperation'); assert.ok(options.signal); return { sessionId: refId, ready: ready || Promise.resolve(binding), release() { released++ } } } }
  return { sessions, count: () => ({ released, called, line }), binding }
}
 test('browser request hash matches Host canonical SHA256 including Unicode', async () => {
  assert.equal(await digestRequest(request), stableDigest(request))
  assert.equal(await digestRequest({ z: ['é', null, true], a: { y: '换行\n', x: -1 } }), stableDigest({ z: ['é', null, true], a: { y: '换行\n', x: -1 } }))
})
 test('only matching host projection and unique human record confirm saved', () => {
  const hash = stableDigest(request), value = fixture(hash)
  assert.equal(verifyJudgmentReceipt(value, sessionId, request, hash).status, 'saved')
  for (const mutate of [
    x => { x.ownerSessionId = 'other' }, x => { x.judgmentReceipts.push(structuredClone(x.judgmentReceipts[0])) },
    x => { x.humanJudgments.push(structuredClone(x.humanJudgments[0])) }, x => { x.humanJudgments[0].createdAt++ },
    x => { x.judgmentReceipts[0].record.actor = 'model' }, x => { x.judgmentReceipts[0].record.executionAuthorized = true },
    x => { x.judgmentReceipts[0].record.candidateHash = 'd'.repeat(64) }, x => { x.judgmentReceipts[0].schema = 'fake' },
    x => { x.judgmentReceipts[0].inputHash = 'e'.repeat(64) }, x => { x.judgmentReceipts[0].record.sourceCommandId = 'other' },
  ]) { const item = fixture(hash); mutate(item); assert.notEqual(verifyJudgmentReceipt(item, sessionId, request, hash).status, 'saved') }
})
 test('equivalent host duplicate receipts remain idempotent; conflicting duplicates fail closed', () => {
  const hash = stableDigest(request), value = fixture(hash), duplicate = structuredClone(value.judgmentReceipts[0])
  duplicate.duplicate = true; duplicate.commandId = 'command-retry'
  value.judgmentReceipts.push(duplicate)
  assert.equal(verifyJudgmentReceipt(value, sessionId, request, hash).status, 'saved')
  duplicate.record.reason = 'different'
  assert.equal(verifyJudgmentReceipt(value, sessionId, request, hash).status, 'unknown')
})
 test('duplicate-only and multiple primary receipts never confirm saved', () => {
  const hash = stableDigest(request)
  const duplicateOnly = fixture(hash)
  duplicateOnly.judgmentReceipts[0].duplicate = true
  duplicateOnly.judgmentReceipts[0].commandId = 'command-retry'
  assert.equal(verifyJudgmentReceipt(duplicateOnly, sessionId, request, hash).status, 'unknown')
  const multiple = fixture(hash)
  const second = structuredClone(multiple.judgmentReceipts[0])
  second.commandId = 'command-second'
  multiple.judgmentReceipts.push(second)
  assert.equal(verifyJudgmentReceipt(multiple, sessionId, request, hash).status, 'unknown')
  const invalidId = fixture(hash)
  invalidId.judgmentReceipts[0].commandId = 12
  assert.equal(verifyJudgmentReceipt(invalidId, sessionId, request, hash).status, 'unknown')
})
 test('journal cleanup is not acknowledged if storage fails to persist deletion', () => {
  const entry = { sessionId, request }
  const raw = JSON.stringify({ [sessionId]: entry })
  const storage = { getItem: () => raw, setItem: () => {} }
  assert.equal(clearJudgmentJournal(storage, sessionId, request.requestId), false)
})
 test('journal is bounded, session-scoped and clears only matching request', async () => {
  const data = new Map(), storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  const run = { runId: request.runId, integrity: { hash: request.runHash }, contractHash: request.contractHash, history: [{ candidates: [{ id: request.candidateId, versionHash: request.candidateHash }] }] }
  const entry = pendingMarker(sessionId, request, await digestRequest(request))
  assert.equal(readJudgmentJournal(storage, sessionId, run).status, 'empty')
  assert.equal(writeJudgmentJournal(storage, sessionId, entry), true)
  assert.equal(writeJudgmentJournal(storage, sessionId, entry), false)
  assert.deepEqual(readJudgmentJournal(storage, sessionId, run), { status: 'marker', entry })
  assert.doesNotMatch(data.get('dsh-ai-coach.pending-judgments.v1'), /证据、排序和回滚/)
  assert.equal(readJudgmentJournal(storage, 'other-session', run).status, 'empty')
  assert.equal(readJudgmentJournal(storage, sessionId, { ...run, runId: 'other' }).status, 'marker', 'the session marker keeps every run locked until reconciliation')
  assert.equal(clearJudgmentJournal(storage, sessionId, 'wrong'), false)
  assert.equal(clearJudgmentJournal(storage, sessionId, request.requestId), true)
  assert.equal(readJudgmentJournal(storage, sessionId, run).status, 'empty')
  assert.equal(writeJudgmentJournal({ getItem() { throw new Error('denied') } }, sessionId, entry), false)
})
 test('expired, corrupt, duplicated and oversized journals fail closed', async () => {
  const data = new Map(), storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  const run = { runId: request.runId, integrity: { hash: request.runHash }, contractHash: request.contractHash, history: [{ candidates: [{ id: request.candidateId, versionHash: request.candidateHash }] }] }
  const createdAt = Date.now() - 900001, entry = { schema: 'dsh-ai-agent-coach/pending/v1', sessionId, request, inputHash: await digestRequest(request), createdAt, expiresAt: createdAt + 900000 }
  assert.equal(writeJudgmentJournal(storage, sessionId, entry), false, 'new writes must never persist full request/reason')
  data.set('dsh-ai-coach.pending-judgments.v1', JSON.stringify({ [sessionId]: entry }))
  assert.equal(readJudgmentJournal(storage, sessionId, run).status, 'marker')
  assert.doesNotMatch(data.get('dsh-ai-coach.pending-judgments.v1'), /证据、排序和回滚/, 'legacy reason must be removed immediately')
  assert.equal(readJudgmentJournal(storage, sessionId, run).status, 'marker', 'marker still prevents new requests')
  assert.equal(writeJudgmentJournal(storage, sessionId, pendingMarker(sessionId, request, entry.inputHash)), false)
  data.set('dsh-ai-coach.pending-judgments.v1', '{broken')
  assert.equal(readJudgmentJournal(storage, sessionId, run).status, 'unavailable')
  assert.equal(writeJudgmentJournal(storage, sessionId, entry), false)
  data.set('dsh-ai-coach.pending-judgments.v1', 'x'.repeat(65537))
  assert.equal(readJudgmentJournal(storage, sessionId, run).status, 'invalid')
  assert.equal(writeJudgmentJournal(storage, sessionId, entry), false)
})
 test('an expired identity can reconcile a matching durable host receipt without the original reason', async () => {
  const hash = stableDigest(request), task = fixture(hash)
  const tombstone = { schema: 'dsh-ai-agent-coach/expired/v1', sessionId, requestId: request.requestId, runId: request.runId, runHash: request.runHash, inputHash: hash }
  assert.equal((await reconcileExpiredJudgment(task, sessionId, tombstone)).status, 'saved')
  task.judgmentReceipts[0].record.reason = 'tampered'
  assert.notEqual((await reconcileExpiredJudgment(task, sessionId, tombstone)).status, 'saved')
})
 test('legacy tombstones require exact identity shape and never unlock without proof', () => {
  const data = new Map(), storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) }
  const run = { runId: request.runId, integrity: { hash: request.runHash }, contractHash: request.contractHash }
  const marker = { schema: 'dsh-ai-agent-coach/expired/v1', sessionId, requestId: request.requestId, runId: request.runId, runHash: request.runHash, inputHash: stableDigest(request) }
  data.set('dsh-ai-coach.pending-judgments.v1', JSON.stringify({ [sessionId]: marker }))
  assert.equal(readJudgmentJournal(storage, sessionId, run).status, 'marker')
  data.set('dsh-ai-coach.pending-judgments.v1', JSON.stringify({ [sessionId]: { ...marker, inputHash: 'invalid' } }))
  assert.equal(readJudgmentJournal(storage, sessionId, run).status, 'invalid')
  assert.equal(writeJudgmentJournal(storage, sessionId, pendingMarker(sessionId, request, stableDigest(request))), false)
})
 test('reason-free marker reconciles a rejected native receipt without inventing a human record', async () => {
  const hash = stableDigest(request), task = fixture(hash), marker = pendingMarker(sessionId, request, hash)
  task.humanJudgments = []
  task.judgmentReceipts[0] = { ...task.judgmentReceipts[0], status: 'rejected', code: 'NOT_RETIRED', message: '宿主拒绝恢复', record: null }
  assert.equal((await reconcileExpiredJudgment(task, sessionId, marker)).status, 'rejected')
  task.judgmentReceipts[0].inputHash = '0'.repeat(64)
  assert.equal((await reconcileExpiredJudgment(task, sessionId, marker)).status, 'unknown')
  task.judgmentReceipts[0].inputHash = hash
  task.judgmentReceipts.push(structuredClone(task.judgmentReceipts[0]))
  assert.equal((await reconcileExpiredJudgment(task, sessionId, marker)).status, 'unknown')
})
 test('matching rejected receipt is reported as rejection and not saved', () => {
  const hash = stableDigest(request), value = fixture(hash)
  value.judgmentReceipts[0] = { ...value.judgmentReceipts[0], status: 'rejected', message: 'fixture rejection', record: null }
  assert.equal(verifyJudgmentReceipt(value, sessionId, request, hash).status, 'rejected')
})
 test('only exact retained Session receives the native command, matching is not saved', async () => {
  const fake = fakeSession()
  assert.equal((await sendHumanCommand(fake.sessions, sessionId, request, () => true, 100)).status, 'awaiting')
  assert.deepEqual(fake.count(), { released: 1, called: 1, line: `/coach-judge ${JSON.stringify(request)}` })
})
 test('wrong identities and malformed transport fail closed and release', async () => {
  for (const opts of [{ refId: 'other' }, { bindingId: 'other' }, { faceId: 'other' }, { response: { ok: true, value: { matched: 'yes' } } }, { response: { ok: false, error: { message: 'offline' } } }]) {
    const fake = fakeSession(opts)
    await assert.rejects(sendHumanCommand(fake.sessions, sessionId, request, () => true, 100))
    assert.equal(fake.count().released, 1)
    if (opts.refId || opts.bindingId || opts.faceId) assert.equal(fake.count().called, 0)
  }
})
 test('timeout or navigation before ready cannot issue a late command', async () => {
  let resolve
  const ready = new Promise(done => { resolve = done }), fake = fakeSession({ ready })
  await assert.rejects(sendHumanCommand(fake.sessions, sessionId, request, () => true, 10), /超时/)
  resolve(fake.binding)
  await new Promise(done => setImmediate(done))
  assert.equal(fake.count().released, 1)
  assert.equal(fake.count().called, 0)
  const moved = fakeSession()
  assert.equal((await sendHumanCommand(moved.sessions, sessionId, request, () => false, 100)).status, 'cancelled')
  assert.equal(moved.count().called, 0)
})
 test('a timed out in-flight command keeps outcome unknown and does not resend', async () => {
  let called = 0, resolve
  const fake = fakeSession({ command() { called++; return new Promise(done => { resolve = done }) } })
  await assert.rejects(sendHumanCommand(fake.sessions, sessionId, request, () => true, 10), /状态未知/)
  resolve({ ok: true, value: { matched: true } })
  await new Promise(done => setImmediate(done))
  assert.equal(called, 1)
  assert.equal(fake.count().released, 1)
})
 test('Report explicitly enables record-only UI while missing runtime capabilities remain locked', () => {
  assert.match(source, /function JudgingCard\(\{ run, sessionId, coach, sessions, enabled = false \}\)/)
  assert.match(source, /const nativeJudgingReady = enabled === true && coach\?\.ownerSessionId === sessionId/)
  assert.match(source, /h\(JudgingCard, \{[^\n]*enabled:\s*true/)
  assert.match(source, /typeof sessions\?\.retain === 'function'/)
})
