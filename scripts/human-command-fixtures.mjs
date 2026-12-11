// Offline fixture using the ACTUAL command handler and projection reducer.
// No real Agent is created; no live Session, model or business command is called.
import { apply, registerCoachProjection, buildTaskContract, coachRecordOf, runEvolutionArena, createArenaRun } from '../lib/index.js'
export async function humanCommandFixture(id = 'session-native-fixture') {
  const contract = buildTaskContract({ goal: 'Native human command fixture', category: 'feature' })
  const input = { goal: contract.goal, contract, runId: 'run-native-fixture', candidates: [
    { id: 'candidate-a', agent: 'A', output: 'Safe fixture plan A with tests.', evidence: [] },
    { id: 'candidate-b', agent: 'B', output: 'Alternative fixture plan B.', evidence: [] },
  ] }
  // With no judge this is intentionally reference-only, not a real arena victory.
  const run = createArenaRun(await runEvolutionArena(input), input)
  let definition, state, seq = 0, serial = 0
  const commands = new Map()
  const registry = {
    register(value) { definition = value; return () => {} },
    stateOf(session, key) { if (session.id !== id || key !== 'coachTask') throw new Error('wrong fixture Session'); return state },
  }
  registerCoachProjection(registry)
  state = { ...definition.init({ id }, 0), contract: coachRecordOf(contract).contract, runs: [run], humanJudgments: [], judgmentReceipts: [], candidateGates: [] }
  const dispose = apply({ sessionProjections: registry, get: name => name === 'sessionProjections' ? registry : undefined, commands: { register(value) { commands.set(value.name, value); return () => {} } } })
  const actor = { id, session: { id, header: { id } }, ctx: { sessionProjections: registry } }
  const request = (changes = {}) => ({ requestId: `req-fixture-${++serial}`, runId: run.runId, runHash: run.integrity.hash, contractHash: run.contractHash,
    candidateId: run.history.at(-1).candidates[0].id, candidateHash: run.history.at(-1).candidates[0].versionHash, action: 'pick', score: 82, reason: 'Offline fixture reason', ...changes })
  const prepare = (payload, options = {}) => {
    const commandId = `native-command-${++serial}`, args = JSON.stringify(payload)
    const runEvent = { type: 'command/run', seq: ++seq, data: { name: 'coach-judge', commandId, args, source: { kind: 'user' } } }
    state = definition.apply(state, runEvent)
    const result = commands.get('coach-judge').handler({ commandId, rawInput: args, agent: options.agent || actor, signal: options.signal || new AbortController().signal })
    return { payload, commandId, result, runEvent }
  }
  const settle = pending => {
    const event = { type: 'command/done', seq: ++seq, data: { commandId: pending.commandId, kind: pending.result.kind, text: pending.result.text } }
    state = definition.apply(state, event)
    return { receipt: JSON.parse(pending.result.text), state, event }
  }
  const execute = (payload, options) => settle(prepare(payload, options))
  return { id, contract, run, actor, request, prepare, settle, execute, commands, registry,
    get state() { return state }, view: () => definition.wire.view(state), dispose }
}
