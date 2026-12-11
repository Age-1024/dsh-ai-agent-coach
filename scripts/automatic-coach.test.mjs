import test from 'node:test'
import assert from 'node:assert/strict'
import { AUTO_COACH_CONTEXT, automaticCoachText, isUserCoachAgent, registerAutomaticCoach } from '../lib/automatic-coach.js'
import { readSessionTask, buildTaskContract, coachRecordOf, COACH_RECORD_PREFIX, apply } from '../lib/index.js'

function agent(id = 'session-root', origin) {
  const contexts = new Map()
  let registrations = 0, released = 0, injectionsReleased = 0
  const instance = { id, session: { id, header: { id, origin } }, ctx: {
    systemPrompt: { context(definition) {
      registrations++
      assert.equal(definition.name, AUTO_COACH_CONTEXT)
      assert.equal(definition.order, 590)
      assert.equal(contexts.has(definition.name), false)
      contexts.set(definition.name, definition)
      let active = true
      return () => { if (active) { active = false; contexts.delete(definition.name); released++ } }
    } },
    inject(keys, callback) { assert.deepEqual(keys, ['systemPrompt']); callback(this); let active = true; return () => { if (active) { active = false; injectionsReleased++ } } },
  } }
  return { instance, contexts, counts: () => ({ registrations, released, injectionsReleased }) }
}
function owner(roots = []) {
  const events = new Map()
  const ctx = {
    agents: { roots: () => roots },
    on(name, callback) { assert.equal(name, 'agent/created'); events.set(name, callback); return () => events.delete(name) },
    inject(keys, callback) { if (keys[0] === 'agents') callback(this); return () => {} },
  }
  return { ctx, created: instance => events.get('agent/created')?.({ agent: instance, source: 'resume' }), events }
}
function projections(values = {}) {
  return { stateOf(session, key) { return values[session.id]?.[key] ?? null } }
}
const dataOf = text => JSON.parse(text.split('<coach-session-data>\n')[1].split('\n</coach-session-data>')[0])

 test('only valid user roots are coached; child and missing identities are omitted', () => {
  assert.equal(isUserCoachAgent(agent().instance), true)
  assert.equal(isUserCoachAgent(agent('child', 'subagent').instance), false)
  for (const invalid of [null, { id: 'current', session: { id: 'current', header: {} } }, { id: 'a', session: { id: 'b', header: {} } }, { id: 'a', session: { id: 'a' } }]) {
    assert.equal(isUserCoachAgent(invalid), false)
    assert.equal(automaticCoachText(invalid, {}, readSessionTask), '')
  }
})
 test('existing roots and new/resumed roots get one scoped context each', () => {
  const first = agent('first'), second = agent('second'), child = agent('child', 'subagent')
  const host = owner([first.instance, child.instance])
  const dispose = registerAutomaticCoach(host.ctx, { readTask: readSessionTask, resolveProjections: () => projections() })
  assert.equal(first.contexts.size, 1)
  assert.equal(child.contexts.size, 0)
  host.created(first.instance)
  host.created(second.instance)
  host.created(second.instance)
  assert.equal(first.counts().registrations, 1)
  assert.equal(second.counts().registrations, 1)
  dispose(); dispose()
  assert.deepEqual(first.counts(), { registrations: 1, released: 1, injectionsReleased: 1 })
  assert.deepEqual(second.counts(), { registrations: 1, released: 1, injectionsReleased: 1 })
  assert.equal(host.events.size, 0)
})
 test('each model assembly sees only its own current durable goal and steps', () => {
  const first = agent('first'), second = agent('second')
  const values = {
    first: { goal: { current: { goal: { objective: '修复第一会话接口', phase: 'active' } } }, todos: [{ content: '调查第一会话', status: 'in_progress' }] },
    second: { goal: { goal: { objective: '验证第二会话', phase: 'paused' } }, todos: [{ content: '第二会话测试', status: 'pending' }] },
  }
  const host = owner([first.instance, second.instance])
  const dispose = registerAutomaticCoach(host.ctx, { readTask: readSessionTask, resolveProjections: () => projections(values) })
  const text = () => first.contexts.get(AUTO_COACH_CONTEXT).text()
  assert.equal(dataOf(text()).goal, '修复第一会话接口')
  assert.equal(dataOf(text()).nextStep.text, '调查第一会话')
  assert.doesNotMatch(text(), /验证第二会话|第二会话测试/)
  assert.equal(dataOf(second.contexts.get(AUTO_COACH_CONTEXT).text()).goalPhase, 'paused')
  values.first.todos = [{ content: '提交第一会话证据', status: 'pending' }]
  assert.equal(dataOf(text()).nextStep.text, '提交第一会话证据')
  dispose()
})
 test('blank sessions get no invented goal and casual conversation is not forced into a task', () => {
  const text = automaticCoachText(agent().instance, projections(), readSessionTask)
  assert.equal(dataOf(text).status, 'no-goal')
  assert.equal(dataOf(text).goal, '')
  assert.equal(dataOf(text).contract, null)
  assert.match(text, /普通闲聊正常回答/)
  assert.match(text, /没有目标或范围时先澄清\/只读探索/)
})
 test('the scoped guide preserves stored scope, version and evidence gaps without accepting them', () => {
  const c = buildTaskContract({ goal: '安全改动接口', category: 'feature', allowedPaths: ['lib/example.js'], mode: 'exam' })
  const record = { contract: coachRecordOf(c).contract, reviewIssue: '哈希不一致' }
  const text = automaticCoachText(agent().instance, projections({ 'session-root': { goal: { objective: c.goal }, coachTask: record } }), readSessionTask)
  const data = dataOf(text)
  assert.deepEqual(data.contract.allowedPaths, ['lib/example.js'])
  assert.equal(data.contract.mode, 'exam')
  assert.equal(data.contract.hash, c.integrity.hash)
  assert.equal(data.gateReview.status, 'invalid')
  assert.match(text, /没有证据返回blocked/)
  assert.match(text, /不自行恢复暂停目标/)
})
 test('adoptable candidate text is a reference, not engineering execution authorization', () => {
  const text = automaticCoachText(agent().instance, projections({ 'session-root': { coachTask: { runs: [{ runId: 'run-fixture', contractHash: 'fixture', adoptedWinner: { id: 'a', versionHash: 'fixture-version' } }] } } }), readSessionTask)
  assert.equal(dataOf(text).candidateReference.executionAuthorized, false)
  assert.match(text, /不等于执行授权或交付/)
})
 test('missing or failed projection capabilities return explicit blocked guidance', () => {
  assert.match(automaticCoachText(agent().instance, undefined, readSessionTask), /投影服务不可用/)
  assert.match(automaticCoachText(agent().instance, { stateOf() { throw new Error('unavailable') } }, readSessionTask), /读取失败：blocked/)
  assert.match(automaticCoachText(agent().instance, projections({ 'session-root': { coachTask: { ownerSessionId: 'other' } } }), readSessionTask), /所有者不匹配：blocked/)
})
 test('installing and rendering guidance never sends messages, creates agents or calls models', () => {
  const root = agent()
  root.instance.ctx.llm = { stream() { assert.fail('no model request') } }
  root.instance.prompt = () => assert.fail('no user message')
  root.instance.session.append = () => assert.fail('no durable mutation')
  const host = owner([root.instance])
  host.ctx.agents.create = () => assert.fail('no agent creation')
  const dispose = registerAutomaticCoach(host.ctx, { readTask: readSessionTask, resolveProjections: () => projections() })
  for (let i = 0; i < 3; i++) assert.match(root.contexts.get(AUTO_COACH_CONTEXT).text(), /普通闲聊/)
  dispose()
})
 test('no optional services and late injection after disposal are harmless', () => {
  assert.doesNotThrow(() => registerAutomaticCoach({})())
  const root = agent(); let delayed
  root.instance.ctx.inject = (keys, callback) => { delayed = callback; return () => {} }
  const host = owner([root.instance])
  const dispose = registerAutomaticCoach(host.ctx, { readTask: readSessionTask, resolveProjections: () => projections() })
  dispose()
  delayed(root.instance.ctx)
  assert.equal(root.contexts.size, 0)
})
 test('a throwing projection resolver never breaks model context assembly', () => {
  const root = agent(), host = owner([root.instance])
  const dispose = registerAutomaticCoach(host.ctx, { readTask: readSessionTask, resolveProjections() { throw new Error('service unavailable') } })
  const context = root.contexts.get(AUTO_COACH_CONTEXT)
  assert.doesNotThrow(() => context.text())
  assert.match(context.text(), /投影服务不可用/)
  dispose()
})
 test('real apply does not add missing projection subscriptions on each assembly', () => {
  const root = agent(), host = owner([root.instance])
  let projectionInjections = 0
  root.instance.ctx.get = () => undefined
  const originalInject = root.instance.ctx.inject
  root.instance.ctx.inject = function(keys, callback) {
    if (keys[0] === 'sessionProjections') { projectionInjections++; return () => {} }
    return originalInject.call(this, keys, callback)
  }
  const dispose = apply(host.ctx)
  const context = root.contexts.get(AUTO_COACH_CONTEXT)
  for (let i = 0; i < 3; i++) context.text()
  assert.equal(projectionInjections, 0, 'reading model context must not subscribe/register projection services')
  dispose()
})
 test('contract text fallback preserves the same goal, scope and hash as structured metadata', async () => {
  const tools = new Map()
  const dispose = apply({ tools: { register(definition) { tools.set(definition.name, definition); return () => {} } } })
  const value = await tools.get('coach_task_contract').execute({ goal: '契约通道一致性', category: 'feature', mode: 'exam', allowedPaths: ['lib/example.js'] })
  const marker = value.text.split('\n').find(line => line.startsWith(COACH_RECORD_PREFIX))
  assert.ok(marker)
  assert.deepEqual(JSON.parse(marker.slice(COACH_RECORD_PREFIX.length)), value.coachRecord)
  assert.equal(value.coachRecord.contract.contractHash, value.contract.integrity.hash)
  assert.deepEqual(value.coachRecord.contract.allowedPaths, ['lib/example.js'])
  dispose()
})
 test('plugin apply wires automatic guidance without losing tool registration', () => {
  const root = agent(), host = owner([root.instance]), tools = []
  host.ctx.tools = { register(definition) { tools.push(definition.name); return () => {} } }
  const dispose = apply(host.ctx)
  assert.equal(root.contexts.size, 1)
  assert.ok(tools.includes('coach_task_contract'))
  assert.ok(tools.includes('coach_evolution_arena'))
  assert.ok(tools.includes('coach_gate_review'))
  dispose()
  assert.equal(root.contexts.size, 0)
})
