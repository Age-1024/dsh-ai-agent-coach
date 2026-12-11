// Real React + jsdom integration fixture. Uses only local fakes, never a live Session.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { webcrypto } from 'node:crypto'
import { stableDigest } from '../lib/arena-policy.js'
import { humanCommandFixture } from './human-command-fixtures.mjs'
// Test dependencies are caller-selected; never silently read another project.
// The current-machine evidence command supplies these two package roots explicitly.
const require = createRequire(process.env.DSH_COACH_REACT_TEST_PACKAGE || new URL('../package.json', import.meta.url))
const requireDesktop = createRequire(process.env.DSH_COACH_DOM_TEST_PACKAGE || new URL('../package.json', import.meta.url))
const { JSDOM } = requireDesktop('jsdom')
const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://127.0.0.1:19387/' })
for (const key of ['window','document','navigator','HTMLElement','Event','MouseEvent','sessionStorage','TextEncoder','TextDecoder']) {
  if (dom.window[key] !== undefined) Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true })
}
Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true })
globalThis.IS_REACT_ACT_ENVIRONMENT = true
const React = require('react')
const { createRoot } = require('react-dom/client')
const { act } = React
const source = readFileSync(new URL('../client/client.js', import.meta.url), 'utf8')
let plugin
new Function('window', 'require', source)({ __ModuleLoader__: { load(mod) { plugin = mod.factory(() => React) } } }, () => React)
const { JudgingCard, digestRequest } = globalThis.__DSH_COACH_TEST_HOOKS__
const sessionId = 'session-mounted-fixture'
const run = { runId: 'run-mounted', integrity: { hash: 'a'.repeat(64) }, contractHash: 'b'.repeat(64), history: [{ candidates: [{ id: 'candidate-a', agent: 'A', versionHash: 'c'.repeat(64) }] }] }
const flush = async () => { await act(async () => { await new Promise(resolve => setImmediate(resolve)) }) }
const setValue = async (element, value, event = 'change') => act(async () => {
  const proto = element.tagName === 'SELECT' ? dom.window.HTMLSelectElement.prototype : element.tagName === 'TEXTAREA' ? dom.window.HTMLTextAreaElement.prototype : dom.window.HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(element, value)
  element.dispatchEvent(new dom.window.Event(event, { bubbles: true }))
})
const check = async element => act(async () => { element.click() })
function host() {
  const commands = []
  let released = 0
  const sessions = { retain(id) { return { sessionId: id, ready: Promise.resolve({ sessionId: id, session: { sessionId: id, command: async line => { commands.push(line); return { ok: true, value: { matched: true } } } } }), release() { released++ } } } }
  return { sessions, commands, releases: () => released }
}
const candidate = JSON.stringify(['candidate-a', 'c'.repeat(64)])
async function fillAndSubmit(container, version = candidate, action = 'pick') {
  await setValue(container.querySelector('select'), version)
  await setValue(container.querySelectorAll('select')[1], action)
  await setValue(container.querySelector('input[type=number]'), '82', 'input')
  await setValue(container.querySelector('textarea'), 'fixture 用户理由', 'input')
  if (!container.querySelector('input[type=checkbox]').checked) await check(container.querySelector('input[type=checkbox]'))
  await act(async () => { container.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })); await new Promise(resolve => setImmediate(resolve)) })
}
function savedCoach(request, hash) {
  const record = { id: 'fixture-id', requestId: request.requestId, inputHash: hash, parentSessionId: sessionId, sourceCommandId: 'command-1', actor: 'human-command', runId: request.runId, runHash: request.runHash, contractHash: request.contractHash, candidateId: request.candidateId, candidateHash: request.candidateHash, action: request.action, score: request.score, reason: request.reason, createdAt: 12, eligibility: { open: false, reason: 'fixture' }, executionAuthorized: false }
  return { ownerSessionId: sessionId, runs: [run], humanJudgments: [record], judgmentReceipts: [{ schema: 'dsh-ai-agent-coach/human-receipt/v1', commandId: 'command-1', requestId: request.requestId, parentSessionId: sessionId, inputHash: hash, status: 'saved', code: null, message: 'fixture', duplicate: false, record: structuredClone(record) }] }
}

test('mounted form submits once, waits for real-shaped projection receipt, and restores the journal without resending', async () => {
  sessionStorage.clear()
  const fake = host(), container = document.getElementById('root')
  let root = createRoot(container)
  const render = async coach => { await act(async () => root.render(React.createElement(JudgingCard, { enabled: true, run, sessionId, coach, sessions: fake.sessions }))); await flush() }
  await render({ ownerSessionId: sessionId, runs: [run], humanJudgments: [], judgmentReceipts: [] })
  await fillAndSubmit(container)
  assert.equal(fake.commands.length, 1)
  const payload = JSON.parse(fake.commands[0].slice('/coach-judge '.length))
  assert.equal(payload.candidateId, 'candidate-a')
  assert.equal(payload.score, 82)
  assert.doesNotMatch(container.textContent, /已保存人工评判/)
  assert.match(container.textContent, /等待本会话持久回执/)
  assert.equal(fake.releases(), 1)
  await act(async () => root.unmount())
  root = createRoot(container)
  await render({ ownerSessionId: sessionId, runs: [run], humanJudgments: [], judgmentReceipts: [] })
  assert.equal(fake.commands.length, 1, 'remount must never resend')
  assert.match(container.textContent, /未确认请求/)
  const hash = await digestRequest(payload)
  assert.equal(hash, stableDigest(payload))
  await render(savedCoach(payload, hash))
  assert.match(container.textContent, /已保存人工评判/)
  assert.match(container.textContent, /未执行候选代码/)
  assert.equal(JSON.parse(sessionStorage.getItem('dsh-ai-coach.pending-judgments.v1'))[sessionId], undefined)
  await act(async () => root.unmount())
})

test('mounted form completes the actual native handler and projection chain', async () => {
  sessionStorage.clear()
  const fixture = await humanCommandFixture(sessionId)
  const container = document.getElementById('root'), root = createRoot(container)
  let calls = 0
  const sessions = { retain(id) { return { sessionId: id, ready: Promise.resolve({ sessionId: id, session: { sessionId: id, command: async line => {
    calls++; fixture.execute(JSON.parse(line.slice('/coach-judge '.length))); return { ok: true, value: { matched: true } }
  } } }), release() {} } } }
  const before = fixture.view()
  const render = async coach => { await act(async () => root.render(React.createElement(JudgingCard, { enabled: true, run: fixture.run, sessionId, coach, sessions }))); await flush() }
  await render(before)
  const candidate = fixture.run.history.at(-1).candidates[0]
  await fillAndSubmit(container, JSON.stringify([candidate.id, candidate.versionHash]))
  assert.equal(calls, 1)
  assert.equal(fixture.state.humanJudgments.length, 1)
  assert.doesNotMatch(container.textContent, /已保存人工评判/, 'transport admission is not persistence')
  await render(fixture.view())
  assert.match(container.textContent, /已保存人工评判/)
  assert.equal(JSON.parse(sessionStorage.getItem('dsh-ai-coach.pending-judgments.v1'))[sessionId], undefined)
  assert.equal(fixture.state.humanJudgments[0].executionAuthorized, false)
  await act(async () => root.unmount()); fixture.dispose()
})

test('refresh after native rejection reconciles a reason-free marker and unlocks without resending', async () => {
  sessionStorage.clear()
  const fixture = await humanCommandFixture(sessionId)
  const container = document.getElementById('root'); let root = createRoot(container), calls = 0
  const sessions = { retain(id) { return { sessionId: id, ready: Promise.resolve({ sessionId: id, session: { sessionId: id, command: async line => {
    calls++; fixture.execute(JSON.parse(line.slice('/coach-judge '.length))); return { ok: true, value: { matched: true } }
  } } }), release() {} } } }
  const render = async coach => { await act(async () => root.render(React.createElement(JudgingCard, { enabled: true, run: fixture.run, sessionId, coach, sessions }))); await flush() }
  await render(fixture.view())
  const candidate = fixture.run.history.at(-1).candidates[0]
  await fillAndSubmit(container, JSON.stringify([candidate.id, candidate.versionHash]), 'restore')
  assert.equal(fixture.state.humanJudgments.length, 0)
  assert.equal(fixture.state.judgmentReceipts[0].code, 'NOT_RETIRED')
  assert.doesNotMatch(sessionStorage.getItem('dsh-ai-coach.pending-judgments.v1'), /fixture 用户理由/)
  await act(async () => root.unmount()); root = createRoot(container)
  await render(fixture.view()); await flush()
  assert.match(container.textContent, /无需恢复|宿主已拒绝/)
  assert.equal(calls, 1)
  assert.equal(JSON.parse(sessionStorage.getItem('dsh-ai-coach.pending-judgments.v1'))[sessionId], undefined)
  assert.doesNotMatch(container.textContent, /已保存人工评判/)
  await fillAndSubmit(container, JSON.stringify([candidate.id, candidate.versionHash]), 'retire')
  assert.equal(calls, 2, 'a confirmed rejection permits a new explicit human action')
  assert.doesNotMatch(container.textContent, /已保存人工评判/, 'the preceding receipt must not label the new request saved')
  await render(fixture.view())
  assert.match(container.textContent, /已保存人工评判/)
  assert.equal(fixture.state.humanJudgments.length, 1)
  assert.equal(fixture.state.humanJudgments[0].action, 'retire')
  await act(async () => root.unmount()); fixture.dispose()
})

test('the public Report explicitly opens the actual native recording path', async () => {
  sessionStorage.clear()
  const fixture = await humanCommandFixture(sessionId)
  const container = document.getElementById('root'), root = createRoot(container)
  let calls = 0
  const sessions = { retain(id) { return { sessionId: id, ready: Promise.resolve({ sessionId: id, session: { sessionId: id, command: async line => {
    calls++; fixture.execute(JSON.parse(line.slice('/coach-judge '.length))); return { ok: true, value: { matched: true } }
  } } }), release() {} } } }
  plugin.apply({ sessions, layout: { selectPanel() {} }, uiWorkspace: { openSession() {} }, slots: { inject(_key, effect) { effect() }, register() { return () => {} } } })
  const Report = globalThis.__DSH_COACH_TEST_HOOKS__.Report
  const render = async () => { const row = { id: sessionId, blank: false, displayTitle: 'Native fixture', projectionValues: { goal: { objective: fixture.contract.goal }, todos: null, coachTask: fixture.view() } }; await act(async () => root.render(React.createElement(Report, { row, onBack() {}, onOpen() {} }))); await flush() }
  await render()
  assert.match(container.textContent, /提交人工评判/)
  const candidate = fixture.run.history.at(-1).candidates[0]
  await fillAndSubmit(container, JSON.stringify([candidate.id, candidate.versionHash]))
  assert.equal(calls, 1)
  await render()
  assert.match(container.textContent, /已保存人工评判/)
  assert.match(container.textContent, /原生人工 1 条/)
  assert.equal(fixture.state.humanJudgments[0].executionAuthorized, false)
  await act(async () => root.unmount()); fixture.dispose()
})

test('standalone card requires explicit enablement even when all form fields are filled', async () => {
  sessionStorage.clear()
  const fake = host(), container = document.getElementById('root'), root = createRoot(container)
  await act(async () => root.render(React.createElement(JudgingCard, { run, sessionId, coach: { ownerSessionId: sessionId, runs: [run], humanJudgments: [], judgmentReceipts: [] }, sessions: fake.sessions })))
  await flush()
  await fillAndSubmit(container)
  assert.equal(fake.commands.length, 0)
  assert.equal(container.querySelector('button[type=submit]').disabled, true)
  assert.equal(sessionStorage.getItem('dsh-ai-coach.pending-judgments.v1'), null)
  await act(async () => root.unmount())
})

test('in-flight command can commit after navigation and must never be implicitly retried', async () => {
  sessionStorage.clear()
  const container = document.getElementById('root'), root = createRoot(container)
  let resolve, calls = 0, commits = 0
  const sessions = { retain(id) { return { sessionId: id, ready: Promise.resolve({ sessionId: id, session: { sessionId: id, command() {
    calls++
    return new Promise(done => { resolve = () => { commits++; done({ ok: true, value: { matched: true } }) } })
  } } }), release() {} } } }
  const first = { enabled: true, run, sessionId, coach: { ownerSessionId: sessionId, runs: [run], humanJudgments: [], judgmentReceipts: [] }, sessions }
  await act(async () => root.render(React.createElement(JudgingCard, first))); await flush()
  await fillAndSubmit(container)
  assert.equal(calls, 1)
  await act(async () => root.render(React.createElement(JudgingCard, { ...first, sessionId: 'session-other' }))); await flush()
  resolve(); await flush()
  assert.equal(commits, 1, 'navigation cannot cancel an already-issued native command')
  assert.equal(calls, 1, 'no automatic resend after navigation')
  await act(async () => root.render(React.createElement(JudgingCard, first))); await flush()
  assert.match(container.textContent, /未确认请求/)
  assert.match(container.textContent, /不会自动重发/)
  assert.equal(container.querySelectorAll('button').length, 1, 'unknown outcome must not offer a retry')
  assert.equal(container.querySelector('button[type=submit]').disabled, true)
  assert.equal(calls, 1)
  await act(async () => root.unmount())
})

test('submitting while previous command is unresolved must not unlock on late completion', async () => {
  sessionStorage.clear()
  const container = document.getElementById('root'), root = createRoot(container)
  let resolveOld, resolveNew, calls = 0
  const sessions = { retain(id) { return { sessionId: id, ready: Promise.resolve({ sessionId: id, session: { sessionId: id, command() {
    calls++
    return new Promise(done => { if (id === sessionId) resolveOld = done; else resolveNew = done })
  } } }), release() {} } } }
  const first = { enabled: true, run, sessionId, coach: { ownerSessionId: sessionId, runs: [run], humanJudgments: [], judgmentReceipts: [] }, sessions }
  await act(async () => root.render(React.createElement(JudgingCard, first))); await flush(); await fillAndSubmit(container)
  await act(async () => root.render(React.createElement(JudgingCard, { ...first, sessionId: 'session-other', coach: { ownerSessionId: 'session-other', runs: [run], humanJudgments: [], judgmentReceipts: [] } }))); await flush(); await fillAndSubmit(container)
  assert.equal(calls, 2)
  resolveOld({ ok: true, value: { matched: true } }); await flush()
  await act(async () => { container.querySelector('form').dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })); await new Promise(done => setImmediate(done)) })
  assert.equal(calls, 2, 'old completion must never unlock active request')
  resolveNew({ ok: true, value: { matched: true } }); await flush()
  await act(async () => root.unmount())
})

test('switching session while retain is pending never issues a late command', async () => {
  sessionStorage.clear()
  const container = document.getElementById('root'), root = createRoot(container)
  let resolve, calls = 0, releases = 0
  const ready = new Promise(done => { resolve = done })
  const sessions = { retain(id) { return { sessionId: id, ready, release() { releases++ } } } }
  const first = { enabled: true, run, sessionId, coach: { ownerSessionId: sessionId, runs: [run], humanJudgments: [], judgmentReceipts: [] }, sessions }
  await act(async () => root.render(React.createElement(JudgingCard, first))); await flush()
  await fillAndSubmit(container)
  await act(async () => root.render(React.createElement(JudgingCard, { ...first, sessionId: 'session-other' }))); await flush()
  resolve({ sessionId, session: { sessionId, command() { calls++; return Promise.resolve({ ok: true, value: { matched: true } }) } } })
  await flush()
  assert.equal(calls, 0)
  assert.equal(releases, 1)
  assert.doesNotMatch(container.textContent, /命令已匹配/)
  await act(async () => root.unmount())
})
