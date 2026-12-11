import { z } from 'zod'
import { stableDigest, assessBoundGateReport } from './arena-policy.js'

export const HUMAN_COMMAND = 'coach-judge'
const hash = z.string().regex(/^[a-f0-9]{64}$/)
const identity = z.string().min(1).max(256)
export const humanRequestSchema = z.object({
  requestId: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{7,127}$/),
  runId: identity, runHash: hash, contractHash: hash.nullable(), candidateId: identity, candidateHash: hash,
  action: z.enum(['pick', 'retire', 'restore']), score: z.number().int().min(0).max(100),
  reason: z.string().trim().min(1).max(2000),
}).strict()
export const humanJudgmentSchema = z.object({
  id: z.string(), requestId: z.string(), inputHash: hash, parentSessionId: identity, sourceCommandId: identity,
  actor: z.literal('human-command'), runId: identity, runHash: hash, contractHash: hash.nullable(),
  candidateId: identity, candidateHash: hash, action: z.enum(['pick', 'retire', 'restore']),
  score: z.number().int().min(0).max(100), reason: z.string(), createdAt: z.number().nonnegative(),
  eligibility: z.object({ open: z.boolean(), reason: z.string().nullable() }), executionAuthorized: z.literal(false),
}).strict()
export const humanReceiptSchema = z.object({
  schema: z.literal('dsh-ai-agent-coach/human-receipt/v1'), commandId: z.string(), requestId: z.string().nullable(),
  parentSessionId: z.string().nullable(), inputHash: hash.nullable(), status: z.enum(['saved', 'rejected']), code: z.string().nullable(),
  message: z.string(), duplicate: z.boolean(), record: humanJudgmentSchema.nullable(),
}).strict()

export function parseHumanRequest(raw) {
  let object
  try {
    if (typeof raw !== 'string' || Buffer.byteLength(raw, 'utf8') > 16384) throw new Error('invalid size')
    object = JSON.parse(raw)
  } catch { return { ok: false, requestId: null, code: 'INVALID_JSON', message: '请求不是有效JSON或超过16KB' } }
  const parsed = humanRequestSchema.safeParse(object)
  if (parsed.success) return { ok: true, request: parsed.data, requestId: parsed.data.requestId }
  const requestId = typeof object?.requestId === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._-]{7,127}$/.test(object.requestId) ? object.requestId : null
  const path = parsed.error.issues[0]?.path[0]
  return { ok: false, requestId, code: path === 'score' ? 'INVALID_SCORE' : path === 'reason' ? 'INVALID_REASON' : 'INVALID_REQUEST', message: path === 'score' ? '评分必须是0到100的整数' : path === 'reason' ? '必须填写1到2000字的理由' : '请求字段、身份或版本无效；不接受调用方指定来源身份' }
}
export function humanSelection(records, runId, parentSessionId) {
  let selected = null
  const retired = new Map()
  for (const record of records || []) {
    if (record.runId !== runId || parentSessionId && record.parentSessionId !== parentSessionId) continue
    const key = `${record.candidateId}:${record.candidateHash}`
    if (record.action === 'retire') { retired.set(key, record); if (selected?.candidateId === record.candidateId && selected?.candidateHash === record.candidateHash) selected = null }
    else if (record.action === 'restore') retired.delete(key)
    else if (record.action === 'pick' && !retired.has(key)) selected = record
  }
  return { selected, retired: [...retired.values()] }
}
export function rejectedHumanReceipt({ commandId = '', parentSessionId = null, requestId = null, inputHash = null, code, message }) {
  return { schema: 'dsh-ai-agent-coach/human-receipt/v1', commandId, parentSessionId, requestId, inputHash, status: 'rejected', code, message, duplicate: false, record: null }
}
export function createHumanJudgment(state, parsed, { parentSessionId, commandId, now = Date.now() }) {
  const requestId = parsed.requestId || null
  const inputHash = parsed.ok ? stableDigest(parsed.request) : null
  const reject = (code, message) => rejectedHumanReceipt({ parentSessionId, commandId, requestId, inputHash, code, message })
  if (!parsed.ok) return reject(parsed.code, parsed.message)
  if (typeof parentSessionId !== 'string' || !parentSessionId) return reject('NO_PARENT', '缺少宿主确认的当前会话')
  if (state?.ownerSessionId && state.ownerSessionId !== parentSessionId) return reject('PARENT_MISMATCH', '人工请求不属于当前会话')
  const request = parsed.request
  const records = state?.humanJudgments || []
  const previous = records.find(record => record.parentSessionId === parentSessionId && record.requestId === request.requestId)
  if (previous) return previous.inputHash === inputHash
    ? { schema: 'dsh-ai-agent-coach/human-receipt/v1', commandId, parentSessionId, requestId, inputHash, status: 'saved', code: null, message: '重复请求：原记录已保存，未再次选拔', duplicate: true, record: previous }
    : reject('REQUEST_CONFLICT', '同一请求ID不能用于不同评分或动作，请创建新请求')
  if (records.length >= 1000) return reject('CAPACITY', '人工记录达到1000条上限，拒绝新增而非删除历史')
  const run = state?.runs?.find(item => item.runId === request.runId)
  if (!run) return reject('UNKNOWN_RUN', '当前会话没有这个完整场次，旧摘要不能用于人工选拔')
  if (run.integrity.hash !== request.runHash || run.contractHash !== request.contractHash) return reject('STALE_RUN', '场次或契约版本已经不匹配，请重新加载')
  const frame = run.history.at(-1)
  const candidates = frame?.candidates || run.initialCandidates
  const matches = candidates.filter(candidate => candidate.id === request.candidateId && candidate.versionHash === request.candidateHash)
  if (matches.length !== 1) return reject('STALE_CANDIDATE', '候选版本不存在或不唯一，请重新选择')
  const candidate = matches[0]
  const selection = humanSelection(records, run.runId, parentSessionId)
  const wasRetired = selection.retired.some(item => item.candidateId === candidate.id && item.candidateHash === candidate.versionHash)
  if (request.action === 'pick' && wasRetired) return reject('RETIRED_CANDIDATE', '候选已被人工淘汰，请先明确恢复')
  if (request.action === 'restore' && !wasRetired) return reject('NOT_RETIRED', '候选没有被人工淘汰，无需恢复')
  let eligibility = { open: false, reason: '人工动作仅记录，不执行代码、部署或删除文件' }
  if (request.action === 'pick') {
    const current = state.contract?.id === run.contractId && state.contract?.contractHash === run.contractHash
    const ranked = frame?.judge === 'strong-model' && frame?.comparisonComplete && run.history.every(round => round.comparisonComplete) && frame.rankings.some(item => item.id === candidate.id && item.versionHash === candidate.versionHash && item.admissible !== false)
    const report = [...run.gateReports, ...(state.candidateGates || [])].filter(item => item?.runId === run.runId && item?.candidateId === candidate.id && item?.candidateHash === candidate.versionHash && item?.contractHash === run.contractHash).at(-1)
    const assessed = current && ranked ? assessBoundGateReport({ contract: run.contract, candidate, runId: run.runId, report }) : null
    eligibility = assessed ? { open: assessed.open, reason: assessed.reason || null } : { open: false, reason: current ? '没有完整有效的裁判排名，选择只作方向记录' : '不是当前任务契约，选择只作历史方向记录' }
  }
  const record = { id: `human-${stableDigest({ parentSessionId, requestId })}`, requestId, inputHash, parentSessionId,
    sourceCommandId: commandId, actor: 'human-command', runId: request.runId, runHash: request.runHash, contractHash: request.contractHash,
    candidateId: candidate.id, candidateHash: candidate.versionHash, action: request.action, score: request.score, reason: request.reason,
    createdAt: now, eligibility, executionAuthorized: false }
  const action = { pick: '选中', retire: '淘汰', restore: '恢复' }[request.action]
  return { schema: 'dsh-ai-agent-coach/human-receipt/v1', commandId, requestId, parentSessionId, inputHash, status: 'saved', code: null,
    message: `人工${action}已写入会话记录${request.action === 'pick' && !eligibility.open ? '（仅方向，不可采用）' : ''}；未执行代码`, duplicate: false, record }
}
const emptyState = () => ({ contract: null, arena: null, decisions: [], agents: [], metrics: null, updatedSeq: 0, seen: 0 })
function addReceipt(base, receipt, seq) {
  base = { ...base, diagnostics: { toolResults: base.seen || 0, lastAt: seq, lastKind: 'human-judgment', lastDetail: receipt.message, lastRejected: receipt.status === 'rejected' ? receipt.message : null, channel: 'native-command' } }
  if ((base.judgmentReceipts || []).length >= 2000) return { ...base, judgmentIssue: rejectedHumanReceipt({ ...receipt, code: 'RECEIPT_CAPACITY', message: '保存回执达到上限，拒绝新增；原生命令仍在会话日志中' }), updatedSeq: seq }
  return { ...base, judgmentReceipts: [...(base.judgmentReceipts || []), receipt], judgmentIssue: null, updatedSeq: seq }
}
// Only paired, host-created native command events can certify human judgments.
// Ordinary tool output, copied text or kind=human declarations never enter here.
export function foldHumanCommand(state, event) {
  if (event.type === 'command/run') {
    if (event.data?.name !== HUMAN_COMMAND || event.data?.source?.kind !== 'user' || typeof event.data.commandId !== 'string') return state
    const base = state || emptyState()
    if ((base.judgmentReceipts || []).some(item => item.commandId === event.data.commandId)) return base
    const pending = base.pendingHumanCommands || []
    if (pending.some(item => item.commandId === event.data.commandId)) return base
    const parsed = parseHumanRequest(event.data.args)
    if (pending.length >= 128 || (base.judgmentReceipts || []).length >= 2000) return { ...base, judgmentIssue: rejectedHumanReceipt({ commandId: event.data.commandId, requestId: parsed.requestId, inputHash: parsed.ok ? stableDigest(parsed.request) : null, code: 'CAPACITY', message: '待处理命令或回执已达上限，未保存新评判' }), updatedSeq: event.seq }
    return { ...base, pendingHumanCommands: [...pending, { commandId: event.data.commandId, args: typeof event.data.args === 'string' && Buffer.byteLength(event.data.args, 'utf8') <= 16384 ? event.data.args : '', requestId: parsed.requestId }], updatedSeq: event.seq }
  }
  if (event.type !== 'command/done' || !state) return state
  const pending = state.pendingHumanCommands?.find(item => item.commandId === event.data?.commandId)
  if (!pending) return state
  const base = { ...state, pendingHumanCommands: state.pendingHumanCommands.filter(item => item.commandId !== pending.commandId) }
  const parsed = parseHumanRequest(pending.args)
  let decoded
  try { decoded = humanReceiptSchema.parse(JSON.parse(event.data.text)) } catch { decoded = null }
  const reject = (code, message) => addReceipt(base, rejectedHumanReceipt({ commandId: pending.commandId, requestId: pending.requestId, inputHash: parsed.ok ? stableDigest(parsed.request) : null, code, message }), event.seq)
  if (!decoded || decoded.commandId !== pending.commandId || decoded.requestId !== pending.requestId || decoded.inputHash !== (parsed.ok ? stableDigest(parsed.request) : null)) return reject('INVALID_RECEIPT', '命令没有返回匹配的保存回执；未保存人工评判')
  if (base.ownerSessionId && decoded.parentSessionId && base.ownerSessionId !== decoded.parentSessionId) return reject('PARENT_MISMATCH', '回执不属于当前会话')
  if (event.data.kind !== 'success') return addReceipt(base, decoded.status === 'rejected' ? decoded : rejectedHumanReceipt({ commandId: pending.commandId, requestId: pending.requestId, inputHash: parsed.ok ? stableDigest(parsed.request) : null, code: 'COMMAND_ERROR', message: '命令失败，未保存人工评判' }), event.seq)
  if (decoded.status === 'rejected') return addReceipt(base, decoded, event.seq)
  if (!parsed.ok || !decoded.record || decoded.record.parentSessionId !== decoded.parentSessionId) return reject('INVALID_RECEIPT', '成功回执缺少合法请求或宿主来源')
  const record = decoded.record
  const request = parsed.request
  const fields = ['requestId', 'runId', 'runHash', 'contractHash', 'candidateId', 'candidateHash', 'action', 'score', 'reason']
  if (record.id !== `human-${stableDigest({ parentSessionId: decoded.parentSessionId, requestId: request.requestId })}` || record.inputHash !== stableDigest(request) || fields.some(key => record[key] !== request[key])) return reject('INVALID_RECEIPT', '回执内容与原始人工请求不一致')
  const existed = (base.humanJudgments || []).find(item => item.requestId === request.requestId && item.parentSessionId === decoded.parentSessionId)
  if (!existed && record.sourceCommandId !== pending.commandId) return reject('INVALID_RECEIPT', '新记录没有匹配的宿主命令身份')
  const expected = createHumanJudgment(base, parsed, { parentSessionId: decoded.parentSessionId, commandId: pending.commandId, now: record.createdAt })
  if (expected.status !== 'saved') return addReceipt(base, expected, event.seq)
  if ((base.judgmentReceipts || []).length >= 2000) return reject('RECEIPT_CAPACITY', '回执上限已满，未新增人工评判')
  return addReceipt({ ...base, ownerSessionId: decoded.parentSessionId, humanJudgments: existed ? base.humanJudgments : [...(base.humanJudgments || []), expected.record] }, expected, event.seq)
}
