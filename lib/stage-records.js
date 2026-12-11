import { z } from 'zod'
import { stableDigest } from './arena-policy.js'
const hash = z.string().regex(/^[a-f0-9]{64}$/)
export const stageReportSchema = z.object({
  schema: z.literal('dsh-ai-agent-coach/stage-report/v1'), id: hash,
  sessionId: z.string().min(1), contractId: z.string().min(1), contractHash: hash,
  stageId: z.string().min(1), status: z.enum(['in_progress', 'reported', 'blocked', 'failed']),
  note: z.string().trim().min(1).max(2000), evidenceRef: z.string().max(2000), verified: z.literal(false),
}).strict()
export const stageStoredSchema = stageReportSchema.extend({ source: z.object({ toolName: z.literal('coach_stage_report'), callId: z.string(), callSeq: z.number(), resultSeq: z.number() }) })
export function stageStateOf(state) {
  const contract = state?.contract
  if (!contract) return { stages: [], currentStageId: null, verified: false }
  const review = state.review && state.review.status !== 'invalid' && !state.reviewIssue && state.review.contractId === contract.id && state.review.contractHash === contract.contractHash ? state.review : null
  const reports = (state.stageReports || []).filter(report => report.contractId === contract.id && report.contractHash === contract.contractHash)
  const stages = contract.stages.map(stage => {
    const latest = reports.filter(report => report.stageId === stage.id).at(-1)
    const ids = Array.isArray(stage.gateIds) ? stage.gateIds : []
    const final = stage.order === contract.stages.length
    const gateRecorded = Boolean(latest?.status === 'reported' && latest.evidenceRef && ids.length && ids.every(id => {
      const item = review?.results?.find(result => result.gateId === id)
      return item?.status === 'pass' && item.evidence && item.evidenceRef && (final || item.evidenceRef === latest.evidenceRef)
    }))
    return { id: stage.id || null, order: stage.order, title: stage.title,
      status: gateRecorded ? 'gate-recorded' : latest?.status === 'reported' ? 'awaiting-review' : latest?.status || 'pending',
      evidenceRef: latest?.evidenceRef || '', note: latest?.note || '', gateIds: ids, gateRecorded, verified: false }
  })
  return { stages, currentStageId: stages.find(stage => !stage.gateRecorded)?.id || null, verified: false }
}
export function createStageReport(state, request, sessionId) {
  const reject = reason => ({ ok: false, status: 'blocked', reason })
  const contract = state?.contract
  if (!sessionId || sessionId === 'current') return reject('缺少真实当前会话')
  if (state?.ownerSessionId && state.ownerSessionId !== sessionId) return reject('当前记录属于另一会话')
  if (!contract?.contractHash || request.contractHash !== contract.contractHash) return reject('当前契约哈希缺失或已改变，请重新读取契约')
  const stage = contract.stages.find(item => item.id === request.stageId)
  if (!stage) return reject('阶段ID不存在；旧契约需重新生成以补齐阶段ID')
  const current = stageStateOf(state).stages.find(item => !item.gateRecorded)
  if (current && stage.order > current.order) return reject('前一阶段尚未记录对应Gate证据，不能跳阶段')
  const payload = { schema: 'dsh-ai-agent-coach/stage-report/v1', sessionId, contractId: contract.id, contractHash: contract.contractHash,
    stageId: stage.id, status: request.status, note: typeof request.note === 'string' ? request.note.trim() : '',
    evidenceRef: typeof request.evidenceRef === 'string' ? request.evidenceRef.trim() : '', verified: false }
  if (payload.status === 'reported' && !payload.evidenceRef) { payload.status = 'blocked'; payload.note = `缺少证据引用，不能报告阶段完成。${payload.note}` }
  const parsed = stageReportSchema.safeParse({ ...payload, id: stableDigest(payload) })
  if (!parsed.success) return reject('阶段状态或备注无效；只能报告进行中、已报告、阻塞或失败，不能自报验收pass')
  const duplicate = (state.stageReports || []).some(report => report.id === parsed.data.id)
  if (!duplicate && (state.stageReports || []).length >= 200) return reject('阶段记录达到200条上限，拒绝新增而非删除旧证据')
  return { ok: true, duplicate, report: parsed.data }
}
export function applyStageReport(state, report, source) {
  const parsed = stageReportSchema.safeParse(report)
  if (!parsed.success || source?.toolName !== 'coach_stage_report') return { ok: false, reason: '阶段记录结构或可信来源无效' }
  const { id, ...payload } = parsed.data
  if (id !== stableDigest(payload)) return { ok: false, reason: '阶段报告完整性不匹配' }
  const checked = createStageReport(state, parsed.data, parsed.data.sessionId)
  if (!checked.ok) return checked
  if (checked.report.id !== id) return { ok: false, reason: '阶段证据状态不一致' }
  return { ok: true, state: { ...state, ownerSessionId: report.sessionId,
    stageReports: checked.duplicate ? state.stageReports : [...(state.stageReports || []), { ...parsed.data, source }] } }
}
