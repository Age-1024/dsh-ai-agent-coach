// The coaching rule exists twice: once for the Host tool (lib/index.js) and once
// inside the browser bundle (client/client.js, which cannot import the Host
// module). This test fails the moment the two disagree, so the sidebar and the
// tool can never advise differently for the same session state.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { nextStepFrom } from '../lib/index.js'

const source = readFileSync(new URL('../client/client.js', import.meta.url), 'utf8')
const React = {
  createElement(type, props, ...children) { return { type, props: { ...(props || {}), children } } },
  useEffect() {},
}
const plugin = (() => {
  let loaded
  new Function('window', 'require', source)(
    { __ModuleLoader__: { load(mod) { loaded = mod.factory((id) => { if (id === 'react') return React; throw new Error(id) }) } } },
    (id) => { if (id === 'react') return React; throw new Error(id) },
  )
  return loaded
})()
const clientNextStep = globalThis.__DSH_COACH_TEST_HOOKS__.nextStepOf

const todo = (content, status) => ({ content, status })
const fixtures = [
  ['projection not delivered', undefined, ''],
  ['projection not delivered, with goal', undefined, '目标'],
  ['no steps, no goal', null, ''],
  ['no steps, with goal', null, '修复登录超时'],
  ['empty list, with goal', [], '修复登录超时'],
  ['in-progress wins', [todo('甲', 'completed'), todo('乙', 'in_progress'), todo('丙', 'pending')], '目标'],
  ['next pending step', [todo('甲', 'completed'), todo('乙', 'pending')], '目标'],
  ['all done needs review', [todo('甲', 'completed'), todo('乙', 'completed')], '目标'],
  ['malformed entries are ignored', [null, { content: '   ', status: 'completed' }, todo('有效', 'pending')], '目标'],
  // A blank step that claims to be in progress is the discriminating case: if
  // either side keeps it, that side advises "continue" instead of "plan".
  ['a blank in-progress step is no step', [{ content: '   ', status: 'in_progress' }], '目标'],
  ['unknown status is not in-progress', [todo('甲', 'weird')], '目标'],
  ['long goal is shortened', null, 'x'.repeat(300)],
]

test('the sidebar and the Host tool advise identically for every session state', () => {
  assert.equal(typeof clientNextStep, 'function', 'the client exposes its rule for this check')
  for (const [label, todos, goal] of fixtures) {
    const host = nextStepFrom(todos, goal)
    const client = clientNextStep(todos, goal)
    assert.deepEqual(client, host, `${label}: client and host disagree`)
  }
})

test('the plugin still registers its tools and no longer only reads its own state', () => {
  assert.equal(plugin.name, 'dsh-ai-agent-coach')
  assert.deepEqual(plugin.inject, ['slots', 'layout', 'uiWorkspace', 'sessions'], 'the client must declare the services it uses: ctx.get alone does not reach an injected service')
})
