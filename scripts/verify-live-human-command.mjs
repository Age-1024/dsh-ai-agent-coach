// Read-only verification of THIS Session's native command log after a real UI
// action. Never executes commands, changes state or prints request/reason text.
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { zstdDecompressSync } from 'node:zlib'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { validateArenaRun, coachRecordOf, COACH_RECORD_PREFIX } from '../lib/index.js'
import { foldHumanCommand } from '../lib/human-judgments.js'
import { humanCandidateReference } from '../lib/automatic-coach.js'
import { candidateVersionHash } from '../lib/arena-policy.js'
import { createHash } from 'node:crypto'
const id = process.env.DSH_SESSION_ID
const phase = process.argv[2] || 'after'
if (!['before', 'after', 'diagnostic'].includes(phase) || !id || !/^session-[a-zA-Z0-9-]+$/.test(id) || !process.env.DSH_HOME) throw new Error('Exact current Session identity required')
const target = 'native-ui-real-candidates-v1'
const file = join(process.env.DSH_HOME, 'sessions', '--E-Agent--', id, 'session.v4.jsonl.zstd')
if (statSync(file).size > 128 * 1024 * 1024) throw new Error('Log exceeds read limit')
const compressed = readFileSync(file), chunks = []
let offset = 0, bytes = 0
while (offset < compressed.length) {
  const value = zstdDecompressSync(compressed.subarray(offset), { info: true })
  const consumed = value.engine.bytesWritten
  if (!Number.isSafeInteger(consumed) || consumed <= 0 || consumed > compressed.length - offset) throw new Error('Cannot establish log frame boundary')
  bytes += value.buffer.length
  if (bytes > 256 * 1024 * 1024) throw new Error('Decoded log exceeds read limit')
  chunks.push(value.buffer); offset += consumed
}
const rows = Buffer.concat(chunks).toString('utf8').split('\n').filter(Boolean).map(line => JSON.parse(line))
if (rows[0]?.id !== id) throw new Error('Session header does not match current identity')
const calls = new Map()
let state = null, anchor = null
for (const row of rows.slice(1)) {
  const event = row.event || row
  if (event.type === 'tool/call') calls.set(event.data?.callId, event.data?.name)
  if (event.type === 'tool/result' && !anchor) {
    const message = event.data?.message
    if (message?.role !== 'tool' || message.toolCallId !== message.source?.callId || message.source?.kind !== 'tool' || calls.get(message.toolCallId) !== 'coach_evolution_arena') continue
    let record = event.data?.meta?.coachRecord
    if (!record) {
      const text = (Array.isArray(message.content) ? message.content : []).filter(part => part.type === 'text').map(part => part.text).join('\n')
      const line = text.split('\n').find(value => value.startsWith(COACH_RECORD_PREFIX))
      try { record = line ? JSON.parse(line.slice(COACH_RECORD_PREFIX.length)) : null } catch { record = null }
    }
    if (record?.run?.runId !== target) continue
    const valid = validateArenaRun(record.run)
    if (!valid.ok) throw new Error(`Target run integrity rejected: ${valid.reason}`)
    if (record.run.contractHash !== '3a380146a551d1935f93b52ca879faa8b077978b87f20c611764a290762d0010') throw new Error('Target run is not bound to the issued task contract')
    anchor = { seq: event.seq, runId: target, runHash: record.run.integrity.hash }
    state = { ownerSessionId: id, contract: coachRecordOf(record.run.contract).contract, runs: [record.run], arena: record.run.arena, decisions: [], agents: [], metrics: null, updatedSeq: event.seq, seen: 0, humanJudgments: [], judgmentReceipts: [], candidateGates: [] }
  } else if (anchor && event.type === 'command/run' && event.data?.name === 'coach-judge' && event.data?.source?.kind === 'user') {
    let request
    try { request = JSON.parse(event.data.args) } catch { request = null }
    if (request?.runId === target) state = foldHumanCommand(state, event)
  } else if (anchor && event.type === 'command/done' && state.pendingHumanCommands?.some(call => call.commandId === event.data?.commandId)) {
    state = foldHumanCommand(state, event)
  }
}
const records = (state?.humanJudgments || []).filter(record => record.parentSessionId === id && record.runId === target)
const receipts = (state?.judgmentReceipts || []).filter(receipt => receipt.parentSessionId === id)
const report = {
  sessionId: id, status: !anchor ? 'target-run-not-yet-readable' : records.length ? 'stored-native-record-observed' : 'awaiting-real-user-command', anchor,
  records: records.map(record => ({ id: record.id, requestId: record.requestId, actor: record.actor, runId: record.runId, runHash: record.runHash, candidateId: record.candidateId, candidateHash: record.candidateHash, contractHash: record.contractHash, sourceCommandId: record.sourceCommandId, action: record.action, executionAuthorized: record.executionAuthorized })),
  receipts: receipts.map(receipt => ({ commandId: receipt.commandId, requestId: receipt.requestId, status: receipt.status, code: receipt.code, duplicate: receipt.duplicate, recordId: receipt.record?.id || null })),
  expectedReferenceFromFreshCode: state ? humanCandidateReference(state, id).reference : null,
  snapshotVersionCheck: state ? state.runs[0].initialCandidates.map(c => ({ id: c.id, stored: c.versionHash, recomputed: candidateVersionHash(c), match: candidateVersionHash(c) === c.versionHash })) : null,
  referenceMatchesPersistedSnapshot: (() => {
    if (!state) return null
    const ref = humanCandidateReference(state, id).reference
    if (!ref) return false
    const c = state.runs[0].initialCandidates.find(x => x.id === ref.candidateId)
    return Boolean(c && c.versionHash === ref.candidateHash && candidateVersionHash(c) === ref.candidateHash)
  })(),
  diskHostCodeStamp: createHash('sha256').update(readFileSync(new URL('../lib/index.js', import.meta.url), 'utf8')).digest('hex').slice(0, 8),
  note: 'Fresh Node module replay of committed native events; expected reference is not evidence the live Host loaded that module. No command execution or live-projection API call.',
}
writeFileSync(fileURLToPath(new URL(`../docs/teaching-loop/native-ui-live-${phase}.json`, import.meta.url)), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
