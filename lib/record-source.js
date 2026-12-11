// Trust comes from a committed Host tool/call paired with its tool/result, never
// from the tool output text or a self-declared name in presentation metadata.
export const COACH_RECORD_WRITERS = Object.freeze({
  coach_task_contract: ['contract'],
  coach_autonomous_orchestrate: ['contract', 'arena'],
  coach_evolution_arena: ['arena'],
  coach_gate_review: ['gate-review'],
  coach_record_decision: ['decision'],
  coach_stage_report: ['stage-report'],
})
const identity = value => typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 256 ? value : null
export function allowedCoachRecord(toolName, kind) {
  return Object.hasOwn(COACH_RECORD_WRITERS, toolName) && COACH_RECORD_WRITERS[toolName].includes(kind)
}
export function trackCoachCall(state, event, emptyState) {
  if (event?.type !== 'tool/call') return state
  const id = identity(event.data?.callId)
  if (!id || !Number.isSafeInteger(event.seq) || event.seq < 0) return state
  const pending = state?.pendingCoachCalls || []
  const closed = state?.closedCoachCalls || []
  if (closed.some(call => call.id === id)) return { ...state, sourceIssue: '教练调用ID已处理，拒绝再次使用或整对重放' }
  const previous = pending.find(call => call.id === id)
  if (previous) {
    if (previous.name === event.data?.name && previous.seq === event.seq) return state
    return { ...state, pendingCoachCalls: pending.map(call => call.id === id ? { ...call, ambiguous: true } : call) }
  }
  if (!Object.hasOwn(COACH_RECORD_WRITERS, event.data?.name)) return state
  const base = state || emptyState()
  if (pending.length >= 128) return { ...base, sourceIssue: '待处理教练调用达到128条上限，未跟踪新调用' }
  if (closed.length + pending.length >= 4096) return { ...base, sourceIssue: '教练调用台账达到4096条上限，拒绝新增而非删除已处理身份' }
  return { ...base, pendingCoachCalls: [...pending, { id, name: event.data.name, seq: event.seq, ambiguous: false }] }
}
export function consumeCoachResult(state, event) {
  const message = event?.data?.message
  const id = identity(message?.toolCallId)
  const sourceId = identity(message?.source?.callId)
  const pending = state?.pendingCoachCalls || []
  const call = pending.find(item => item.id === (id || sourceId))
  const next = state && call ? { ...state, pendingCoachCalls: pending.filter(item => item !== call), closedCoachCalls: [...(state.closedCoachCalls || []), { id: call.id, name: call.name, callSeq: call.seq, resultSeq: Number.isSafeInteger(event.seq) ? event.seq : call.seq }] } : state
  let issue = null
  if (!id || sourceId !== id || message?.role !== 'tool' || message?.source?.kind !== 'tool') issue = '结果缺少匹配的宿主Tool消息身份'
  else if (!call) issue = '没有可配对的教练tool/call（未知来源或重复结果）'
  else if (call.ambiguous) issue = '同一调用ID存在冲突，拒绝写入'
  else if (!Number.isSafeInteger(event.seq) || event.seq <= call.seq) issue = '结果事件序号未晚于调用'
  else if (event.data?.error || message.isError === true) issue = '失败的工具结果不能写入教练记录'
  return { state: next, issue, source: issue ? null : { toolName: call.name, callId: id, callSeq: call.seq, resultSeq: event.seq } }
}
