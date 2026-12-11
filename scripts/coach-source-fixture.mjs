// Synthetic offline fixture pairing ONLY. These events are not product evidence.
// Production must never infer a tool identity from a record kind.
const fixtureTools = {
  contract: 'coach_task_contract', arena: 'coach_evolution_arena',
  'gate-review': 'coach_gate_review', decision: 'coach_record_decision',
  'stage-report': 'coach_stage_report',
}

export function fixtureToolResultEvents(result, explicitToolName) {
  const record = result.data?.meta?.coachRecord
  const text = (result.data?.message?.content || []).filter(item => item.type === 'text').map(item => item.text).join('\n')
  let kind = record?.kind
  if (!kind) {
    try { kind = JSON.parse(text.split('\n').find(line => line.startsWith('COACH-RECORD '))?.slice('COACH-RECORD '.length)).kind } catch {}
  }
  const name = explicitToolName || fixtureTools[kind]
  if (!name) {
    if (/^COACH-RECORD /m.test(text)) throw new Error('Malformed fixture markers require an explicit tool name')
    return [result] // Ordinary marker-free traffic retains the raw reducer path.
  }
  const callId = `offline-fixture-${result.seq}-${name}`
  return [
    { type: 'tool/call', seq: result.seq - 1, data: { callId, name } },
    { ...result, data: { ...result.data, message: { ...result.data?.message, role: 'tool', toolCallId: callId, source: { kind: 'tool', callId } } } },
  ]
}

export function commitFixtureToolResult(rawReducer, state, result, explicitToolName) {
  return fixtureToolResultEvents(result, explicitToolName).reduce(rawReducer, state)
}

// Full log replay exercises the registered projection, including its call ledger.
export function replayFixtureCoachEvents(registerProjection, events) {
  let projection
  registerProjection({ register(definition) { projection = definition; return () => {} } })
  if (!projection) throw new Error('Fixture projection was not registered')
  return events.reduce(projection.apply, projection.init())
}

export function applyFixtureCoachSessionEvent(rawReducer) {
  return (state, event, explicitToolName) => commitFixtureToolResult(rawReducer, state, event, typeof explicitToolName === 'string' ? explicitToolName : undefined)
}
