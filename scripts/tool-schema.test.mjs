import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeToolParameters, withJSONSchema } from '../lib/tool-schema.js'
import { apply } from '../lib/index.js'
import { automaticCoachText } from '../lib/automatic-coach.js'

function definitions() {
  const tools = new Map()
  const dispose = apply({ tools: { register(definition) { tools.set(definition.name, definition); return () => {} } }, commands: { register() { return () => {} } } })
  return { tools, dispose }
}

test('legacy parameters become JSON Schema without requiring optional fields', () => {
  const legacy = { goal: { type: 'string', required: true }, mode: { type: 'string', enum: ['coach'] }, candidates: { type: 'array', items: { type: 'object', additionalProperties: true } } }
  const result = normalizeToolParameters(legacy)
  assert.equal(result.type, 'object')
  assert.deepEqual(result.required, ['goal'])
  assert.equal(result.additionalProperties, false)
  assert.equal(result.properties.goal.required, undefined)
  assert.equal(legacy.goal.required, true)
  assert.deepEqual(result.properties.candidates.items, legacy.candidates.items)
})
test('canonical and no-argument parameters remain valid and independently cloned', () => {
  const input = { type: 'object', properties: { name: { type: 'string' } }, required: ['name'], additionalProperties: false }
  const result = normalizeToolParameters(input)
  assert.deepEqual(result, input)
  result.properties.name.type = 'number'
  assert.equal(input.properties.name.type, 'string')
  assert.deepEqual(normalizeToolParameters({}), { type: 'object', properties: {}, additionalProperties: false })
})
test('all ten registered coach tools expose canonical model-facing parameters', () => {
  const { tools, dispose } = definitions()
  try {
    assert.equal(tools.size, 10)
    for (const definition of tools.values()) {
      assert.equal(definition.parameters.type, 'object', definition.name)
      assert.ok(definition.parameters.properties, definition.name)
      for (const value of Object.values(definition.parameters.properties)) assert.notEqual(typeof value.required, 'boolean')
    }
    assert.deepEqual(tools.get('coach_task_contract').parameters.required, ['goal', 'category'])
    assert.deepEqual(tools.get('coach_stage_report').parameters.required, ['contractHash', 'stageId', 'status', 'note'])
    assert.ok(tools.get('coach_record_decision').parameters.properties.thinking)
    assert.ok(tools.get('coach_autonomous_orchestrate').parameters.properties.judgeRoute)
  } finally { dispose() }
})
test('real goal and scope reach contract and stage report handlers', async () => {
  const { tools, dispose } = definitions()
  try {
    const goal = '把独立文档MCP接入桌面和IDEA'
    const result = await tools.get('coach_task_contract').execute({ goal, category: 'feature', allowedPaths: ['integration/'], acceptance: ['保留已有连接'] })
    assert.equal(result.contract.goal, goal)
    assert.deepEqual(result.contract.allowedPaths, ['integration/'])
    const session = { id: 'schema-fixture-session', header: { id: 'schema-fixture-session' } }
    const state = { ownerSessionId: session.id, contract: result.coachRecord.contract }
    const request = { contractHash: state.contract.contractHash, stageId: state.contract.stages[0].id, status: 'reported', note: '真实本地证据引用', evidenceRef: 'integration/evidence.md' }
    const value = await tools.get('coach_stage_report').execute(request, { agent: { id: session.id, session }, ctx: { sessionProjections: { stateOf() { return state } } } })
    assert.equal(value.coachRecord.kind, 'stage-report')
    assert.equal(value.report.contractHash, request.contractHash)
    assert.equal(value.report.evidenceRef, request.evidenceRef)
    assert.equal(value.report.verified, false)
    assert.match(value.text, /不是独立验收/)
  } finally { dispose() }
})
test('coaching guidance teaches instructions/evidence/correction without automatic arena', () => {
  const agent = { id: 'fresh-coach-session', session: { id: 'fresh-coach-session', header: { id: 'fresh-coach-session' } } }
  const text = automaticCoachText(agent, { stateOf() { return null } }, () => ({ status: 'no-goal', goal: '', progress: {}, nextStep: null }))
  assert.match(text, /怎样给AI下指令/)
  assert.match(text, /证据.*纠错/)
  assert.match(text, /不自动竞技/)
  assert.match(text, /同一错误不原样循环重试/)
  assert.match(text, /普通闲聊正常回答/)
})
