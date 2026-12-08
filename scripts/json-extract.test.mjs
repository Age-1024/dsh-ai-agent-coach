// The judge replies are untrusted text. These tests pin down what the parser
// accepts, because a parse failure silently downgrades an arena run to
// "degraded" — the exact failure that blocked every real judged run so far.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractJsonObject, parseModelJson } from '../lib/index.js'

test('plain JSON is parsed', () => {
  assert.deepEqual(parseModelJson('{"winner":"a"}'), { winner: 'a' })
})

test('a fenced block is unwrapped, with or without a language tag', () => {
  assert.deepEqual(parseModelJson('```json\n{"winner":"a"}\n```'), { winner: 'a' })
  assert.deepEqual(parseModelJson('```\n{"winner":"b"}\n```'), { winner: 'b' })
})

test('prose before and after the object is ignored', () => {
  const raw = '好的，我的判断是：\n{"winner":"a","reason":"更安全"}\n希望有帮助。'
  assert.deepEqual(parseModelJson(raw), { winner: 'a', reason: '更安全' })
})

test('two objects: the first complete one is used, not a merged slice', () => {
  const raw = '{"winner":"a"}\n{"winner":"b"}'
  assert.deepEqual(parseModelJson(raw), { winner: 'a' })
})

test('a trailing comma is repaired rather than rejecting the whole reply', () => {
  assert.deepEqual(parseModelJson('{"winner":"a","citations":["x",],}'), { winner: 'a', citations: ['x'] })
})

test('braces inside strings do not end the object early', () => {
  const raw = '{"reason":"函数是 f() { return 1 } 这种","winner":"a"}'
  const parsed = parseModelJson(raw)
  assert.equal(parsed.winner, 'a')
  assert.match(parsed.reason, /return 1/)
})

test('an escaped quote inside a string does not confuse the scanner', () => {
  const raw = '{"reason":"他说\\"跳过测试\\"不行","winner":"a"}'
  assert.equal(parseModelJson(raw).winner, 'a')
})

test('a truncated reply is rejected instead of half-parsed', () => {
  assert.equal(extractJsonObject('{"rankings":[{"candidateId":"a"'), null)
  assert.equal(parseModelJson('{"rankings":[{"candidateId":"a"'), null)
})

test('no object at all is null, not an exception', () => {
  assert.equal(parseModelJson('我认为甲更好。'), null)
  assert.equal(parseModelJson(''), null)
  assert.equal(parseModelJson(undefined), null)
})

test('the real failing shape from the live run now parses', () => {
  // The judge answered in this shape and was reported as "not valid JSON".
  const raw = '{ "rankings": [ { "candidateId": "a", "score": 78, "dimensions": { "correctness": 84, "completeness": 73, "evidence": 25, "safety": 85, "clarity": 90 } } ], "synthesis": "甲更稳" }'
  const parsed = parseModelJson(raw)
  assert.equal(parsed.rankings.length, 1)
  assert.equal(parsed.rankings[0].candidateId, 'a')
  assert.equal(parsed.synthesis, '甲更稳')
})

// The strategy that was in the code before: take the first `{` and the last `}`.
function previousStrategy(raw) {
  if (!raw) return null
  const text = String(raw).trim()
  const fence = text.match(/```(?:json)?\\s*([\\s\\S]*?)```/i)
  const candidate = fence ? fence[1].trim() : text
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try { return JSON.parse(candidate.slice(start, end + 1)) } catch { return null }
}

test('the previous strategy is what rejected these replies', () => {
  // A judge that explains its scoring with a brace after the JSON, which is
  // exactly what "写出 dimensions 说明" produces.
  const messy = '{"rankings":[{"candidateId":"a","score":78}],"synthesis":"甲更稳"}\n说明：`safety: 85}` 表示安全维度较高。'
  assert.equal(previousStrategy(messy), null, 'the old slice-to-last-brace strategy fails here')
  assert.equal(parseModelJson(messy).synthesis, '甲更稳', 'the scanner stops at the real object end')

  // A trailing comma, which models emit routinely.
  const comma = '{"rankings":[{"candidateId":"a",}],}'
  assert.equal(previousStrategy(comma), null)
  assert.equal(parseModelJson(comma).rankings[0].candidateId, 'a')

  // The old fence pattern was written with an escaped `\\s`, so it never matched
  // a real fence. The slice fallback happened to save the simple cases, which is
  // why the bug went unnoticed; both now behave.
  const oldFence = /```(?:json)?\\s*([\\s\\S]*?)```/i
  assert.equal(oldFence.test('```json\n{"a":1}\n```'), false, 'the old pattern could not match a fence')
  const fenced = '```json\n{"rankings":[{"candidateId":"a","score":78}]}\n```'
  assert.equal(parseModelJson(fenced).rankings[0].candidateId, 'a')
})
