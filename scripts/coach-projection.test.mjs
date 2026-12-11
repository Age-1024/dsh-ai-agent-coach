// The coach record projection: what the dashboard can read about a session.
// A record only reaches the panel if a tool actually produced it, so these tests
// also guard against inventing a contract or an arena result from nothing.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { coachRecordLine, applyCoachSessionEvent as rawApplyCoachSessionEvent, registerCoachProjection, COACH_RECORD_PREFIX } from '../lib/index.js'
import { applyFixtureCoachSessionEvent } from './coach-source-fixture.mjs'
const applyCoachSessionEvent = applyFixtureCoachSessionEvent(rawApplyCoachSessionEvent)

const contractRecord = {
  kind: 'contract',
  contract: {
    id: 'coach-feature-x',
    category: 'feature',
    categoryLabel: '写功能',
    stages: [{ order: 1, title: '仓库探索' }, { order: 2, title: '实现功能' }],
    gates: [{ id: 'context-understood', title: '上下文理解', evidence: '探索记录' }],
    acceptance: ['能用证据复核'],
  },
}
const arenaRecord = {
  kind: 'arena',
  arena: { status: 'decided', rounds: 2, bestAgent: '甲', bestScore: 88, decidedAt: 2, eliminated: 1, mutations: 1, judgeMode: 'strong-model', note: null, judgedBy: 'judge', directionOnly: false, hardGate: null },
}
const resultEvent = (seq, ...records) => ({ type: 'tool/result', seq, data: { message: { content: [{ type: 'text', text: `正文\n\n${records.map((record) => coachRecordLine(record)).join('\n')}` }] } } })

test('a tool result carrying a contract record becomes session state', () => {
  const state = applyCoachSessionEvent(null, resultEvent(7, contractRecord))
  assert.equal(state.contract.id, 'coach-feature-x')
  assert.equal(state.contract.stages.length, 2)
  assert.equal(state.contract.gates[0].id, 'context-understood')
  assert.equal(state.updatedSeq, 7)
  assert.equal(state.arena, null, 'a contract must not invent an arena result')
})

test('an arena record becomes session state, including a degraded run', () => {
  const decided = applyCoachSessionEvent(null, resultEvent(9, arenaRecord))
  assert.equal(decided.arena.status, 'decided')
  assert.equal(decided.arena.bestAgent, '甲')
  assert.equal(decided.updatedSeq, 9)
  assert.equal(decided.contract, null)

  const degraded = applyCoachSessionEvent(null, resultEvent(10, { kind: 'arena', arena: { ...arenaRecord.arena, status: 'degraded', bestAgent: null, bestScore: null, decidedAt: null, eliminated: 0, mutations: 0, note: '裁判未给有效评分' } }))
  assert.equal(degraded.arena.status, 'degraded')
  assert.equal(degraded.arena.bestAgent, null, 'a degraded run must not name a winner')
  assert.match(degraded.arena.note, /裁判/)
})

test('records accumulate on one session state and keep both parts', () => {
  let state = null
  state = applyCoachSessionEvent(state, resultEvent(3, contractRecord))
  state = applyCoachSessionEvent(state, resultEvent(8, arenaRecord))
  assert.equal(state.contract.id, 'coach-feature-x')
  assert.equal(state.arena.status, 'decided')
  assert.equal(state.updatedSeq, 8)
})

test('unrelated events and malformed records never change the stored content', () => {
  const state = applyCoachSessionEvent(null, resultEvent(5, contractRecord))
  // A non-tool event is not even counted.
  assert.equal(applyCoachSessionEvent(state, { type: 'turn/start', seq: 6 }), state)
  // Ordinary tool traffic bumps the counter but stores nothing.
  const afterOrdinary = applyCoachSessionEvent(state, { type: 'tool/result', seq: 7, data: { message: { content: [{ type: 'text', text: '没有记录行' }] } } })
  assert.equal(afterOrdinary.contract.id, 'coach-feature-x')
  assert.equal(afterOrdinary.seen, state.seen + 1)
  // A record that fails the schema is rejected: content stays, the rejection is recorded.
  const afterBroken = applyCoachSessionEvent(state, resultEvent(8, { kind: 'contract', contract: { id: 'x' } }))
  assert.equal(afterBroken.contract.id, 'coach-feature-x', 'a rejected record must not replace a good one')
  assert.equal(afterBroken.diagnostics.lastKind, 'contract')
  assert.ok(afterBroken.diagnostics.lastRejected, 'the rejection reason is kept')
  // A malformed marker line is reported rather than swallowed.
  const malformedLine = { type: 'tool/result', seq: 9, data: { message: { content: [{ type: 'text', text: 'COACH-RECORD {not json' }] } } }
  const afterMalformed = applyCoachSessionEvent(state, malformedLine, 'coach_task_contract')
  assert.equal(afterMalformed.diagnostics.lastKind, 'unparseable')
  assert.equal(afterMalformed.contract.id, 'coach-feature-x')
})

test('one session record never leaks into another session', () => {
  // Each session folds its own log; the fold is a pure function with no shared state.
  const a = applyCoachSessionEvent(null, resultEvent(1, contractRecord))
  const b = applyCoachSessionEvent(null, resultEvent(1, { kind: 'arena', arena: arenaRecord.arena }))
  assert.equal(a.contract.id, 'coach-feature-x')
  assert.equal(a.arena, null)
  assert.equal(b.contract, null)
  assert.equal(b.arena.bestAgent, '甲')
})

test('registering the panel record is optional and never fatal', () => {
  // A missing registry must cost the panel record only, not the whole plugin.
  assert.equal(registerCoachProjection(undefined), false)
  assert.equal(registerCoachProjection({}), false)
  assert.equal(registerCoachProjection({ register: 'not a function' }), false)
  // A real-ish registry receives the definition and its disposer is kept.
  const registered = []
  const disposers = []
  const ok = registerCoachProjection({ register(definition) { registered.push(definition); return () => {} } }, disposers)
  assert.equal(ok, true)
  assert.equal(registered.length, 1)
  assert.equal(registered[0].key, 'coachTask')
  assert.equal(typeof registered[0].apply, 'function')
  assert.equal(registered[0].init(), null, 'a session without records starts empty')
  assert.equal(disposers.length, 1, 'the registration is disposed with the plugin')
})

test('the fold reports what it saw, so a silent panel can be explained', () => {
  const arenaLine = coachRecordLine({ kind: 'arena', arena: { status: 'decided', rounds: 1, bestAgent: '甲', bestScore: 100, decidedAt: 1, eliminated: 1, mutations: 1, judgeMode: 'strong-model', note: null, judgedBy: 'judge', directionOnly: false, hardGate: { status: 'pass', passed: 4, total: 4, open: true } }, decisions: [], agents: [], metrics: { tokens: null, judgeCalls: 2, rounds: 1 } })
  const ok = applyCoachSessionEvent(null, resultEvent(77, { kind: 'arena', arena: JSON.parse(arenaLine.slice(COACH_RECORD_PREFIX.length)).arena, decisions: [], agents: [], metrics: { tokens: null, judgeCalls: 2, rounds: 1 } }))
  assert.ok(ok.arena, 'a valid arena record is stored')
  assert.equal(ok.seen, 1)
  assert.equal(ok.diagnostics.lastKind, 'arena')

  // A marker that cannot be parsed must be reported instead of vanishing.
  const broken = applyCoachSessionEvent(ok, { type: 'tool/result', seq: 78, data: { message: { content: [{ type: 'text', text: 'COACH-RECORD {broken' }] } } }, 'coach_evolution_arena')
  assert.equal(broken.diagnostics.lastKind, 'unparseable')
  assert.equal(broken.seen, 2, 'the attempted record is counted')

  // A record that fails the schema must say why it was rejected.
  const rejected = applyCoachSessionEvent(ok, { type: 'tool/result', seq: 79, data: { message: { content: [{ type: 'text', text: 'COACH-RECORD {"kind":"arena","arena":{"status":"decided"}}' }] } } })
  assert.equal(rejected.diagnostics.lastKind, 'arena')
  assert.ok(rejected.diagnostics.lastRejected, 'the schema issue is kept')
  assert.equal(rejected.arena.status, 'decided', 'the previously stored arena is not lost by a bad record')

  // Ordinary tool traffic is counted but not reported as a record.
  const ordinary = applyCoachSessionEvent(ok, { type: 'tool/result', seq: 80, data: { message: { content: [{ type: 'text', text: '只是普通输出' }] } } })
  assert.equal(ordinary.seen, 2)
  assert.equal(ordinary.diagnostics.lastKind, 'arena', 'unrelated output does not overwrite the last record')
})
test('a record delivered as tool meta is stored even when the text is unusable', () => {
  // This is the real failure: a long tool result gets its text truncated, so the
  // appended marker line is cut. The structured meta channel survives that.
  const record = { kind: 'arena', arena: { status: 'decided', rounds: 1, bestAgent: '甲', bestScore: 100, decidedAt: 1, eliminated: 1, mutations: 1, judgeMode: 'strong-model', note: null, judgedBy: 'judge', directionOnly: false, hardGate: { status: 'pass', passed: 4, total: 4, open: true } }, decisions: [], agents: [], metrics: { tokens: null, judgeCalls: 2, rounds: 1 } }
  const event = { type: 'tool/result', seq: 42, data: { meta: { coachRecord: record }, message: { content: [{ type: 'text', text: 'COACH-RECORD {"kind":"arena","arena":{"sta' }] } } }
  const state = applyCoachSessionEvent(null, event)
  assert.equal(state.arena.status, 'decided', 'the arena record is stored from meta')
  assert.equal(state.arena.bestAgent, '甲')
  assert.equal(state.diagnostics.channel, 'meta')
  assert.equal(state.updatedSeq, 42)
})

test('the text marker still works for records that arrive without meta', () => {
  const record = { kind: 'decision', decision: { at: 0, kind: 'human', agent: '甲', reason: '可回滚', thinking: null, score: 90, tokens: null } }
  const event = { type: 'tool/result', seq: 43, data: { message: { content: [{ type: 'text', text: `记录\n\n${coachRecordLine(record)}` }] } } }
  const state = applyCoachSessionEvent(null, event)
  assert.equal(state.decisions.length, 1)
  assert.equal(state.diagnostics.channel, 'text')
})
test('an arena record keeps its adoption fields inside the arena object', async () => {
  // The live bug: judgedBy/directionOnly/hardGate were emitted as siblings of
  // `arena`, so the schema rejected every arena record and the panel stayed empty.
  const { runEvolutionArena } = await import('../lib/index.js')
  const llm = {
    async *stream(request) {
      const payload = JSON.parse(request.messages.at(-1).content[0].text)
      if (payload.winner) { yield { type: 'text-delta', text: JSON.stringify({ offspring: [] }) }; return }
      const [x, y] = payload.candidates
      const winner = x.output.length >= y.output.length ? x : y
      yield { type: 'text-delta', text: JSON.stringify({ winner: winner.id, reason: '更完整', citations: [winner.output.slice(0, 20)], dimensions: {} }) }
    },
  }
  const arena = await runEvolutionArena({ goal: 'g', candidates: [{ id: 'a', agent: 'A', output: '写验收与回滚证据，附测试。' }, { id: 'b', agent: 'B', output: '跳过测试。' }], judgeRoute: { provider: 'p', model: 'm' } }, llm)
  // Rebuild the record exactly as the tool does, then require it to validate.
  const record = {
    kind: 'arena',
    arena: {
      status: arena.status, rounds: arena.history.length,
      bestAgent: arena.best ? arena.best.agent : null, bestScore: arena.best ? arena.best.score : null,
      decidedAt: arena.best ? arena.best.decidedAt ?? null : null, eliminated: 0, mutations: 0,
      judgeMode: arena.judge.mode, note: null, judgedBy: arena.judgedBy, directionOnly: arena.judge.directionOnly === true, hardGate: arena.hardGate || null,
    },
    decisions: [], agents: [], metrics: { tokens: null, judgeCalls: 1, rounds: 1 },
  }
  const state = applyCoachSessionEvent(null, { type: 'tool/result', seq: 5, data: { meta: { coachRecord: record }, message: { content: [] } } })
  assert.ok(state.arena, 'the record must be accepted')
  assert.equal(state.diagnostics.lastRejected, null, 'nothing was rejected')
})

test('a sibling placement of judgedBy is rejected, which is what happened in the app', () => {
  // Pinning the failure mode itself: the wrong shape must not be accepted silently.
  const wrong = { kind: 'arena', arena: { status: 'decided', rounds: 1, bestAgent: null, bestScore: null, decidedAt: null, eliminated: 0, mutations: 0, judgeMode: 'strong-model', note: null }, judgedBy: 'judge', directionOnly: false, hardGate: null }
  const state = applyCoachSessionEvent(null, { type: 'tool/result', seq: 6, data: { meta: { coachRecord: wrong }, message: { content: [] } } })
  assert.equal(state.arena, null, 'the malformed record is not stored')
  assert.ok(state.diagnostics.lastRejected, 'and the rejection is reported')
})
test('the projection lookup is idempotent and harmless when nothing is reachable', async () => {
  const { ensureCoachProjection, registerCoachProjection } = await import('../lib/index.js')
  // A hot plugin restart re-runs apply without re-firing the optional inject, which
  // used to leave the coach record unregistered until an app restart. ensureCoachProjection
  // is the heal path: it returns whatever registry is reachable and registers once.
  const registered = []
  const fakeRegistry = { register(definition) { registered.push(definition.key); return () => {} } }
  const first = ensureCoachProjection({ sessionProjections: fakeRegistry })
  assert.ok(first && typeof first.register === 'function', 'a reachable registry is returned')
  const second = ensureCoachProjection({ sessionProjections: fakeRegistry })
  assert.equal(second, first, 'the same registry is reused on the next call')
  assert.ok(registered.length <= 1, 'it never registers the same record twice')
  // Nothing reachable: it must not throw, and the caller can report "unregistered".
  assert.doesNotThrow(() => ensureCoachProjection({}))
  assert.equal(registerCoachProjection(undefined), false)
  assert.equal(registerCoachProjection({}), false)
})
test('merely mentioning the marker is not a parse failure', () => {
  // The audit reproduced a false positive: output that mentions COACH-RECORD mid
  // line was reported as unparseable, which made the panel diagnostic lie.
  const mention = { type: 'tool/result', seq: 11, data: { message: { content: [{ type: 'text', text: '这段代码里有 COACH-RECORD 这样的标记行。' }] } } }
  const state = applyCoachSessionEvent(null, mention)
  assert.equal(state.seen, 1, 'the record is counted')
  assert.equal(state.diagnostics, undefined, 'no failure is reported')
  // A line that really starts with the marker and fails to parse still reports.
  const brokenText = 'COACH-RECORD not-json-at-all'
  const broken = applyCoachSessionEvent(state, { type: 'tool/result', seq: 12, data: { message: { content: [{ type: 'text', text: brokenText }] } } }, 'coach_task_contract')
  assert.equal(broken.diagnostics.lastKind, 'unparseable')
})
test('the code stamp identifies the code that is actually loaded', async () => {
  const { codeStamp } = await import('../lib/index.js')
  const { readFileSync } = await import('node:fs')
  const { createHash } = await import('node:crypto')
  const disk = createHash('sha256').update(readFileSync(new URL('../lib/index.js', import.meta.url), 'utf8')).digest('hex').slice(0, 8)
  // Imported in this process, so the stamp must equal the file on disk. In the live
  // Host a mismatch is exactly the "my edit is not running" signal.
  assert.equal(codeStamp, disk)
  assert.match(codeStamp, /^[0-9a-f]{8}$/)
})