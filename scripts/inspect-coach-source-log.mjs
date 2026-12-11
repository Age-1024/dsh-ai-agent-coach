// Read-only inspection of THIS session's compressed durable log. Outputs only
// tool identity/provenance metadata and counts, never message text or credentials.
import { readFileSync, statSync, writeFileSync } from 'node:fs'
import { zstdDecompressSync } from 'node:zlib'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { COACH_RECORD_WRITERS } from '../lib/record-source.js'
const id = process.env.DSH_SESSION_ID
if (!id || !/^session-[a-zA-Z0-9-]+$/.test(id) || !process.env.DSH_HOME) throw new Error('Current DSH session identity is required')
const path = join(process.env.DSH_HOME, 'sessions', '--E-Agent--', id, 'session.v4.jsonl.zstd')
if (statSync(path).size > 128 * 1024 * 1024) throw new Error('Session archive exceeds inspection limit')
const compressed = readFileSync(path)
const chunks = []
let offset = 0, decodedBytes = 0
while (offset < compressed.length) {
  const decoded = zstdDecompressSync(compressed.subarray(offset), { info: true })
  const consumed = decoded.engine.bytesWritten
  if (!Number.isSafeInteger(consumed) || consumed <= 0 || consumed > compressed.length - offset) throw new Error('Cannot establish zstd frame boundary')
  decodedBytes += decoded.buffer.length
  if (decodedBytes > 256 * 1024 * 1024) throw new Error('Decoded log exceeds inspection limit')
  chunks.push(decoded.buffer)
  offset += consumed
}
const rows = Buffer.concat(chunks).toString('utf8').split('\n').filter(Boolean).map(line => JSON.parse(line))
const calls = new Map(), samples = []
let results = 0, ptc = 0, duplicateWriterCallIds = 0
for (const row of rows) {
  const event = row.event || row
  if (event.type === 'tool/call') {
    if (calls.has(event.data?.callId) && Object.hasOwn(COACH_RECORD_WRITERS, event.data?.name)) duplicateWriterCallIds++
    calls.set(event.data?.callId, event.data?.name)
  }
  if (event.type === 'tool/ptc-dispatch') ptc++
  if (event.type !== 'tool/result') continue
  results++
  const message = event.data?.message
  const callId = message?.toolCallId || message?.source?.callId
  const name = calls.get(callId)
  if (typeof name !== 'string' || !name.includes('coach_')) continue
  samples.push({ seq: event.seq, toolName: name, role: message?.role ?? null, hasToolCallId: typeof message?.toolCallId === 'string', sourceKind: message?.source?.kind ?? null,
    IDsMatch: message?.toolCallId === message?.source?.callId, recordKind: event.data?.meta?.coachRecord?.kind ?? null, readonly: event.data?.meta?.coachReadOnly === true })
}
const report = { sessionId: id, status: samples.length ? 'coach-identities-observed' : 'incomplete-no-coach-events', compressedBytes: compressed.length, decodedBytes, frameCount: chunks.length, headerMatches: rows[0]?.id === id, rowCount: rows.length, firstRowKeys: Object.keys(rows[0] || {}), results, ptc, duplicateWriterCallIds, coachResultCount: samples.length, samples }
writeFileSync(fileURLToPath(new URL('../docs/teaching-loop/live-source-log.json', import.meta.url)), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
